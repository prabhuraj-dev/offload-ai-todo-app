// Cuts a Simulator screen recording into an App Store app preview.
//
// Usage, from the repo root:
//   swift scripts/store/preview.swift <recording.mov> <preview.mp4> <segment>...
//
// A segment is "start-end" in seconds of the recording, with an optional "@speed":
// "7.6-14.2" plays as recorded, "4.55-5.1@0.3" plays at 30 percent speed.
// Segments are joined with hard cuts, so cut where the screen is at rest.
//
// The output follows Apple's app preview specification for 6.9 and 6.3 inch iPhones:
// 886 x 1920, 30 fps, H.264 High profile level 4.0 with a 10 Mbps target, and a silent
// stereo AAC track, since App Store Connect expects previews to carry audio.

import AVFoundation
import CoreGraphics
import Foundation
import VideoToolbox

let width = 886
let height = 1920
let fps: Int32 = 30
let sampleRate = 44_100

struct Segment {
  let start: Double
  let end: Double
  let speed: Double
}

func fail(_ message: String) -> Never {
  FileHandle.standardError.write(Data((message + "\n").utf8))
  exit(1)
}

func parse(_ text: String) -> Segment {
  let parts = text.split(separator: "@")
  let range = parts[0].split(separator: "-").compactMap { Double($0) }
  let speed = parts.count > 1 ? Double(parts[1]) : 1
  guard range.count == 2, range[0] < range[1], let speed, speed > 0 else { fail("bad segment: \(text)") }
  return Segment(start: range[0], end: range[1], speed: speed)
}

let args = CommandLine.arguments
guard args.count >= 4 else { fail("usage: preview.swift <recording.mov> <preview.mp4> <start-end[@speed]>...") }
let segments = args[3...].map(parse)
let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
guard let track = asset.tracks(withMediaType: .video).first else { fail("no video track in \(args[1])") }
let outputURL = URL(fileURLWithPath: args[2])
try? FileManager.default.removeItem(at: outputURL)

// MARK: Writer

let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)
let video = AVAssetWriterInput(
  mediaType: .video,
  outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoColorPropertiesKey: [
      AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
      AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
      AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
    AVVideoCompressionPropertiesKey: [
      AVVideoAverageBitRateKey: 10_000_000,
      AVVideoProfileLevelKey: AVVideoProfileLevelH264High40,
      AVVideoMaxKeyFrameIntervalKey: Int(fps),
      AVVideoExpectedSourceFrameRateKey: Int(fps),
      AVVideoAllowFrameReorderingKey: false,
    ],
  ])
video.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(
  assetWriterInput: video,
  sourcePixelBufferAttributes: [
    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
    kCVPixelBufferWidthKey as String: width,
    kCVPixelBufferHeightKey as String: height,
  ])
let audio = AVAssetWriterInput(
  mediaType: .audio,
  outputSettings: [
    AVFormatIDKey: kAudioFormatMPEG4AAC,
    AVSampleRateKey: sampleRate,
    AVNumberOfChannelsKey: 2,
    AVEncoderBitRateKey: 256_000,
  ])
audio.expectsMediaDataInRealTime = false
writer.add(video)
writer.add(audio)
guard writer.startWriting() else { fail("could not start writing: \(String(describing: writer.error))") }
writer.startSession(atSourceTime: .zero)

func checkWriter() {
  if writer.status == .failed { fail("writing failed: \(String(describing: writer.error))") }
}

// MARK: Silence

var silenceFormat = AudioStreamBasicDescription(
  mSampleRate: Float64(sampleRate), mFormatID: kAudioFormatLinearPCM,
  mFormatFlags: kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked, mBytesPerPacket: 4,
  mFramesPerPacket: 1, mBytesPerFrame: 4, mChannelsPerFrame: 2, mBitsPerChannel: 16, mReserved: 0)
var silenceDescription: CMAudioFormatDescription?
CMAudioFormatDescriptionCreate(
  allocator: kCFAllocatorDefault, asbd: &silenceFormat, layoutSize: 0, layout: nil, magicCookieSize: 0,
  magicCookie: nil, extensions: nil, formatDescriptionOut: &silenceDescription)
var silentSamples = 0

/// Writes as much of the silent track as the writer will take, up to the given time.
/// The writer interleaves the two tracks and stops accepting one while it waits for the other,
/// so this never waits: it is called again whenever the picture has moved on.
func writeSilence(until seconds: Double) {
  let target = Int((seconds * Double(sampleRate)).rounded())
  while silentSamples < target, audio.isReadyForMoreMediaData {
    let count = min(sampleRate / 10, target - silentSamples)
    var block: CMBlockBuffer?
    CMBlockBufferCreateWithMemoryBlock(
      allocator: kCFAllocatorDefault, memoryBlock: nil, blockLength: count * 4, blockAllocator: kCFAllocatorDefault,
      customBlockSource: nil, offsetToData: 0, dataLength: count * 4, flags: kCMBlockBufferAssureMemoryNowFlag,
      blockBufferOut: &block)
    CMBlockBufferFillDataBytes(with: 0, blockBuffer: block!, offsetIntoDestination: 0, dataLength: count * 4)
    var sample: CMSampleBuffer?
    CMAudioSampleBufferCreateReadyWithPacketDescriptions(
      allocator: kCFAllocatorDefault, dataBuffer: block!, formatDescription: silenceDescription!, sampleCount: count,
      presentationTimeStamp: CMTime(value: CMTimeValue(silentSamples), timescale: CMTimeScale(sampleRate)),
      packetDescriptions: nil, sampleBufferOut: &sample)
    guard audio.append(sample!) else { fail("could not write audio: \(String(describing: writer.error))") }
    silentSamples += count
  }
}

// MARK: Picture

let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
var frameCount = 0

/// Scales a recorded frame to fill the preview and appends it as the next frame.
func emit(_ source: CVPixelBuffer) {
  var image: CGImage?
  VTCreateCGImageFromCVPixelBuffer(source, options: nil, imageOut: &image)
  guard let image, let pool = adaptor.pixelBufferPool else { fail("could not read a frame") }
  var target: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, pool, &target)
  guard let target else { fail("could not allocate a frame") }

  CVPixelBufferLockBaseAddress(target, [])
  let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(target), width: width, height: height, bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(target), space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  ctx.interpolationQuality = .high
  // The recording is a touch taller than the preview: fill the width and trim top and bottom evenly.
  let scaled = CGFloat(width) * CGFloat(image.height) / CGFloat(image.width)
  ctx.draw(image, in: CGRect(x: 0, y: (CGFloat(height) - scaled) / 2, width: CGFloat(width), height: scaled))
  CVPixelBufferUnlockBaseAddress(target, [])

  let time = CMTime(value: CMTimeValue(frameCount), timescale: fps)
  while !video.isReadyForMoreMediaData {
    checkWriter()
    // The writer wants audio ahead of the picture before it takes more video.
    writeSilence(until: CMTimeGetSeconds(time) + 1)
    usleep(2_000)
  }
  guard adaptor.append(target, withPresentationTime: time) else {
    fail("could not write video: \(String(describing: writer.error))")
  }
  frameCount += 1
  writeSilence(until: Double(frameCount) / Double(fps))
}

for segment in segments {
  let reader = try AVAssetReader(asset: asset)
  // Start a little early, so the frame on screen at the cut is already decoded.
  let lead = max(0, segment.start - 0.5)
  reader.timeRange = CMTimeRange(
    start: CMTime(seconds: lead, preferredTimescale: 600),
    end: CMTime(seconds: segment.end + 0.1, preferredTimescale: 600))
  let output = AVAssetReaderTrackOutput(
    track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
  reader.add(output)
  guard reader.startReading() else { fail("could not read: \(String(describing: reader.error))") }

  // Each output frame shows the recorded frame that was on screen at its moment.
  let step = segment.speed / Double(fps)
  var emitted = 0
  var current: CVPixelBuffer?
  var due: Double { segment.start + Double(emitted) * step }
  while let sample = output.copyNextSampleBuffer() {
    let shown = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sample))
    while let frame = current, due < shown, due < segment.end {
      emit(frame)
      emitted += 1
    }
    if let buffer = CMSampleBufferGetImageBuffer(sample) { current = buffer }
  }
  while let frame = current, due < segment.end {
    emit(frame)
    emitted += 1
  }
  print(String(format: "%7.2f - %7.2f at %.2fx: %d frames", segment.start, segment.end, segment.speed, emitted))
}

let seconds = Double(frameCount) / Double(fps)
video.markAsFinished()
while silentSamples < Int((seconds * Double(sampleRate)).rounded()) {
  checkWriter()
  writeSilence(until: seconds)
  usleep(2_000)
}
audio.markAsFinished()
// The silence may run past the last frame. Ending the session there trims it to the picture.
writer.endSession(atSourceTime: CMTime(value: CMTimeValue(frameCount), timescale: fps))
let finished = DispatchSemaphore(value: 0)
writer.finishWriting { finished.signal() }
finished.wait()
guard writer.status == .completed else { fail("writing failed: \(String(describing: writer.error))") }

let size = (try? FileManager.default.attributesOfItem(atPath: outputURL.path)[.size] as? Int) ?? 0
print(String(format: "wrote %@: %.1f s, %d frames, %.1f MB", args[2], seconds, frameCount, Double(size) / 1_000_000))
if seconds < 15 || seconds > 30 { print("warning: app previews must run 15 to 30 seconds") }
