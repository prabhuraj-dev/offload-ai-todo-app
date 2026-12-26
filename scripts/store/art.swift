// Draws the App Store artwork from code, so every image can be made again after a UI change:
// the captioned screenshots, the product page header and the search results image.
//
// Run from the repo root: swift scripts/store/art.swift
//
// Reads the raw Simulator captures in docs/store/raw/ and writes to docs/store/screenshots/
// and docs/store/header/. Every file is an opaque PNG, as App Store Connect requires.

import AppKit
import CoreGraphics
import CoreText
import Foundation
import ImageIO
import UniformTypeIdentifiers

let space = CGColorSpace(name: CGColorSpace.sRGB)!

func color(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
  CGColor(
    colorSpace: space,
    components: [
      CGFloat((hex >> 16) & 0xFF) / 255,
      CGFloat((hex >> 8) & 0xFF) / 255,
      CGFloat(hex & 0xFF) / 255,
      alpha,
    ])!
}

let white = { (alpha: CGFloat) in color(0xFFFFFF, alpha) }
let shade: UInt32 = 0x1E0E70

func makeContext(_ width: Int, _ height: Int) -> CGContext {
  let ctx = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: space,
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.interpolationQuality = .high
  ctx.setAllowsAntialiasing(true)
  return ctx
}

func save(_ ctx: CGContext, _ path: String) {
  let url = URL(fileURLWithPath: path)
  try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
  precondition(CGImageDestinationFinalize(dest), "could not write \(path)")
  print("wrote \(path) (\(ctx.width) x \(ctx.height))")
}

func load(_ path: String) -> CGImage {
  guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
    let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
  else { fatalError("could not read \(path)") }
  return image
}

func linear(_ ctx: CGContext, _ colors: [CGColor], from: CGPoint, to: CGPoint) {
  let gradient = CGGradient(colorsSpace: space, colors: colors as CFArray, locations: nil)!
  ctx.drawLinearGradient(
    gradient, start: from, end: to, options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
}

func glow(_ ctx: CGContext, _ hex: UInt32, _ alpha: CGFloat, at center: CGPoint, radius: CGFloat) {
  let gradient = CGGradient(
    colorsSpace: space, colors: [color(hex, alpha), color(hex, alpha * 0.45), color(hex, 0)] as CFArray,
    locations: [0, 0.45, 1])!
  ctx.drawRadialGradient(
    gradient, startCenter: center, startRadius: 0, endCenter: center, endRadius: radius, options: [])
}

func rounded(_ rect: CGRect, _ radius: CGFloat) -> CGPath {
  CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
}

/// The aurora from the app icon: violet, with pink light from the upper right and blue from the lower left.
/// Glows are sized by the short side, so a wide banner keeps round pools of light.
func drawAurora(_ ctx: CGContext, _ w: CGFloat, _ h: CGFloat) {
  let unit = min(w, h)
  linear(ctx, [color(0x8468FF), color(0x5A3CF0), color(0x4426CC)], from: CGPoint(x: 0, y: h), to: CGPoint(x: w, y: 0))
  glow(ctx, 0xFF7DB8, 0.9, at: CGPoint(x: w - unit * 0.06, y: h - unit * 0.04), radius: unit * 0.95)
  glow(ctx, 0x52C4FF, 0.85, at: CGPoint(x: unit * 0.02, y: unit * 0.04), radius: unit * 0.9)
  glow(ctx, 0xA892FF, 0.5, at: CGPoint(x: unit * 0.1, y: h - unit * 0.05), radius: unit * 0.6)
}

// MARK: Text

/// SF Rounded, the face the app sets its titles in.
func font(_ size: CGFloat, _ weight: NSFont.Weight) -> CTFont {
  let base = NSFont.systemFont(ofSize: size, weight: weight)
  let descriptor = base.fontDescriptor.withDesign(.rounded) ?? base.fontDescriptor
  return (NSFont(descriptor: descriptor, size: size) ?? base) as CTFont
}

func line(_ text: String, _ font: CTFont, _ fill: CGColor, tracking: CGFloat = 0) -> CTLine {
  CTLineCreateWithAttributedString(
    NSAttributedString(
      string: text,
      attributes: [
        NSAttributedString.Key(kCTFontAttributeName as String): font,
        NSAttributedString.Key(kCTForegroundColorAttributeName as String): fill,
        NSAttributedString.Key(kCTKernAttributeName as String): tracking,
      ]))
}

func width(of line: CTLine) -> CGFloat {
  CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
}

/// Draws one line of text with its baseline at `baseline`, centred on `centerX` or starting at `x`.
func draw(_ ctx: CGContext, _ line: CTLine, baseline: CGFloat, centerX: CGFloat? = nil, x: CGFloat = 0) {
  ctx.textPosition = CGPoint(x: centerX.map { $0 - width(of: line) / 2 } ?? x, y: baseline)
  CTLineDraw(line, ctx)
}

// MARK: Screenshots

struct Shot {
  let name: String
  let headline: [String]
  let detail: String
}

let shots = [
  Shot(name: "01-board", headline: ["Clear your head."], detail: "Every todo, sorted into groups."),
  Shot(name: "02-capture", headline: ["Type it the way", "you think it."], detail: "Write a whole thought. Offload does the rest."),
  Shot(name: "03-ai", headline: ["One sentence in.", "Three todos out."], detail: "AI splits, tidies and files each one."),
  Shot(name: "04-voice", headline: ["Or just say it."], detail: "Dictation is built in."),
  Shot(name: "05-notes", headline: ["Details where", "you need them."], detail: "Notes, groups and Priority on every todo."),
  Shot(name: "06-dark", headline: ["Easy on the eyes."], detail: "A calm glass design, light or dark."),
  Shot(name: "07-done", headline: ["Done feels good."], detail: "Check it off and watch it land in Done."),
]

/// A 6.9 inch App Store screenshot: a caption over the capture, set in a plain device frame.
func drawShot(_ shot: Shot) {
  let w: CGFloat = 1320
  let h: CGFloat = 2868
  let ctx = makeContext(Int(w), Int(h))
  drawAurora(ctx, w, h)

  // The device sits at the bottom, with the caption centred in the space above it.
  let capture = load("docs/store/raw/\(shot.name).png")
  let screenWidth: CGFloat = 1000
  let screenHeight = (screenWidth * CGFloat(capture.height) / CGFloat(capture.width)).rounded()
  let bezel: CGFloat = 22
  let screenRadius: CGFloat = 154
  let bottomMargin: CGFloat = 64
  let screen = CGRect(x: (w - screenWidth) / 2, y: bottomMargin + bezel, width: screenWidth, height: screenHeight)
  let body = screen.insetBy(dx: -bezel, dy: -bezel)

  let headlineFont = font(116, .bold)
  let detailFont = font(50, .medium)
  let lineHeight: CGFloat = 132
  let gap: CGFloat = 40
  let detailHeight: CGFloat = 60
  let blockHeight = CGFloat(shot.headline.count) * lineHeight + gap + detailHeight
  let captionSpace = h - body.maxY
  var top = h - (captionSpace - blockHeight) / 2 - 10
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: -6), blur: 28, color: color(shade, 0.35))
  for text in shot.headline {
    draw(ctx, line(text, headlineFont, white(1), tracking: -1.2), baseline: top - lineHeight * 0.76, centerX: w / 2)
    top -= lineHeight
  }
  draw(ctx, line(shot.detail, detailFont, white(0.86)), baseline: top - gap - detailHeight * 0.74, centerX: w / 2)
  ctx.restoreGState()

  // Device body with a soft shadow, then a rim that catches light on the upper left.
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: -36), blur: 110, color: color(shade, 0.6))
  ctx.addPath(rounded(body, screenRadius + bezel))
  ctx.setFillColor(color(0x0B0B10))
  ctx.fillPath()
  ctx.restoreGState()

  ctx.saveGState()
  ctx.addPath(rounded(body.insetBy(dx: 2, dy: 2), screenRadius + bezel - 2))
  ctx.setLineWidth(4)
  ctx.replacePathWithStrokedPath()
  ctx.clip()
  linear(
    ctx, [white(0.55), white(0.14), white(0.3)], from: CGPoint(x: body.minX, y: body.maxY),
    to: CGPoint(x: body.maxX, y: body.minY))
  ctx.restoreGState()

  ctx.saveGState()
  ctx.addPath(rounded(screen, screenRadius))
  ctx.clip()
  ctx.draw(capture, in: screen)
  ctx.restoreGState()

  save(ctx, "docs/store/screenshots/\(shot.name).png")
}

// MARK: Header and search results

struct Card {
  let text: String
  let done: Bool
}

/// A backdrop todo. `x` and `y` run from -1 to 1 across the canvas, from its centre.
struct Drift {
  let card: Card
  let x: CGFloat
  let y: CGFloat
  let tilt: CGFloat
  let alpha: CGFloat

  init(_ text: String, done: Bool = false, x: CGFloat, y: CGFloat, tilt: CGFloat, alpha: CGFloat) {
    self.card = Card(text: text, done: done)
    self.x = x
    self.y = y
    self.tilt = tilt
    self.alpha = alpha
  }
}

/// A todo as a sheet of frosted glass, the way the board shows it.
func drawCard(_ ctx: CGContext, _ card: Card, in rect: CGRect, alpha: CGFloat = 1) {
  let radius = rect.height * 0.36
  let unit = rect.height / 120

  // Shadow outside the glass only, so the translucent body stays clean.
  ctx.saveGState()
  ctx.addRect(rect.insetBy(dx: -400 * unit, dy: -400 * unit))
  ctx.addPath(rounded(rect, radius))
  ctx.clip(using: .evenOdd)
  ctx.setShadow(offset: CGSize(width: 0, height: -14 * unit), blur: 44 * unit, color: color(shade, 0.4 * alpha))
  ctx.addPath(rounded(rect, radius))
  ctx.setFillColor(color(shade))
  ctx.fillPath()
  ctx.restoreGState()

  ctx.saveGState()
  ctx.addPath(rounded(rect, radius))
  ctx.clip()
  linear(
    ctx, [white(0.4 * alpha), white(0.2 * alpha)], from: CGPoint(x: rect.minX, y: rect.maxY),
    to: CGPoint(x: rect.maxX, y: rect.minY))
  ctx.restoreGState()

  ctx.saveGState()
  ctx.addPath(rounded(rect.insetBy(dx: 1.5 * unit, dy: 1.5 * unit), radius - 1.5 * unit))
  ctx.setLineWidth(3 * unit)
  ctx.replacePathWithStrokedPath()
  ctx.clip()
  linear(
    ctx, [white(0.95 * alpha), white(0.3 * alpha), white(0.5 * alpha)], from: CGPoint(x: rect.minX, y: rect.maxY),
    to: CGPoint(x: rect.maxX, y: rect.minY))
  ctx.restoreGState()

  // Checkbox: an open ring, or a filled disc with a check once done.
  let box = CGRect(x: rect.minX + 34 * unit, y: rect.midY - 26 * unit, width: 52 * unit, height: 52 * unit)
  if card.done {
    ctx.setFillColor(white(alpha))
    ctx.fillEllipse(in: box)
    ctx.move(to: CGPoint(x: box.midX - 12 * unit, y: box.midY - 1 * unit))
    ctx.addLine(to: CGPoint(x: box.midX - 4 * unit, y: box.midY - 9 * unit))
    ctx.addLine(to: CGPoint(x: box.midX + 12 * unit, y: box.midY + 9 * unit))
    ctx.setStrokeColor(color(0x5A3CF0, alpha))
    ctx.setLineWidth(6.5 * unit)
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    ctx.strokePath()
  } else {
    ctx.setStrokeColor(white(0.95 * alpha))
    ctx.setLineWidth(6 * unit)
    ctx.strokeEllipse(in: box.insetBy(dx: 3 * unit, dy: 3 * unit))
  }

  let label = line(card.text, font(46 * unit, .semibold), white((card.done ? 0.72 : 1) * alpha))
  let textX = box.maxX + 26 * unit
  let baseline = rect.midY - 16 * unit
  draw(ctx, label, baseline: baseline, x: textX)
  if card.done {
    ctx.setStrokeColor(white(0.72 * alpha))
    ctx.setLineWidth(4 * unit)
    ctx.setLineCap(.round)
    ctx.move(to: CGPoint(x: textX, y: rect.midY))
    ctx.addLine(to: CGPoint(x: textX + width(of: label), y: rect.midY))
    ctx.strokePath()
  }
}

func cardWidth(_ card: Card, height: CGFloat) -> CGFloat {
  let unit = height / 120
  return (34 + 52 + 26 + 44) * unit + width(of: line(card.text, font(46 * unit, .semibold), white(1)))
}

/// A wide banner. The phrase and three todos sit inside `safe`, the part every device shows.
/// Around them float fainter todos that may be cropped away.
func drawBanner(width w: CGFloat, height h: CGFloat, safe: CGRect, drift: [Drift], path: String) {
  let ctx = makeContext(Int(w), Int(h))
  drawAurora(ctx, w, h)

  // `safe` is given from the top left, like Apple's templates. Flip it into drawing space.
  let area = CGRect(x: safe.minX, y: h - safe.minY - safe.height, width: safe.width, height: safe.height)
  // Everything is laid out for a 1646 x 661 area and scaled to the one given.
  let unit = min(area.width / 1646, area.height / 661)

  // Faint todos drifting around the centre, tilted a little so they read as backdrop.
  for item in drift {
    let cardHeight = 104 * unit
    let cardW = cardWidth(item.card, height: cardHeight)
    ctx.saveGState()
    ctx.translateBy(x: w / 2 + item.x * w / 2, y: h / 2 + item.y * h / 2)
    ctx.rotate(by: item.tilt * .pi / 180)
    drawCard(
      ctx, item.card, in: CGRect(x: -cardW / 2, y: -cardHeight / 2, width: cardW, height: cardHeight),
      alpha: item.alpha)
    ctx.restoreGState()
  }

  // The phrase, as large as the safe area allows.
  let phrase = "Get it out of your head."
  var size = 150 * unit
  while width(of: line(phrase, font(size, .bold), white(1), tracking: -size * 0.012)) > 1500 * unit { size -= 1 }
  ctx.saveGState()
  ctx.setShadow(offset: CGSize(width: 0, height: -8 * unit), blur: 36 * unit, color: color(shade, 0.4))
  draw(
    ctx, line(phrase, font(size, .bold), white(1), tracking: -size * 0.012), baseline: area.midY + 78 * unit,
    centerX: area.midX)
  ctx.restoreGState()

  // One sentence, already split into three todos, one of them done.
  let cards = [Card(text: "Call mum", done: false), Card(text: "Buy oat milk", done: true), Card(text: "Draft the agenda", done: false)]
  let cardHeight = 124 * unit
  let spacing = 40 * unit
  let widths = cards.map { cardWidth($0, height: cardHeight) }
  var x = area.midX - (widths.reduce(0, +) + spacing * CGFloat(cards.count - 1)) / 2
  for (card, cardW) in zip(cards, widths) {
    drawCard(ctx, card, in: CGRect(x: x, y: area.midY - 190 * unit, width: cardW, height: cardHeight))
    x += cardW + spacing
  }

  save(ctx, path)
}

for shot in shots { drawShot(shot) }

// Product page header: 21:9, with the safe area Apple's template marks.
// The backdrop todos sit to the sides of the safe area, and above and below it.
drawBanner(
  width: 3840, height: 1646, safe: CGRect(x: 1097, y: 493, width: 1646, height: 661),
  drift: [
    Drift("Renew home insurance", x: -0.8, y: 0.38, tilt: -5, alpha: 0.5),
    Drift("Morning run", x: -0.86, y: -0.04, tilt: 2, alpha: 0.3),
    Drift("Water the plants", done: true, x: -0.68, y: -0.42, tilt: 4, alpha: 0.42),
    Drift("Reply to Dana", x: 0.66, y: 0.4, tilt: 5, alpha: 0.5),
    Drift("Refill vitamin D", x: 0.85, y: 0.02, tilt: -2, alpha: 0.3),
    Drift("Return library books", done: true, x: 0.72, y: -0.4, tilt: -4, alpha: 0.42),
    Drift("Pick up dry cleaning", x: -0.2, y: 0.7, tilt: 3, alpha: 0.34),
    Drift("Plan dinner with Priya", x: 0.2, y: -0.7, tilt: -3, alpha: 0.34),
  ],
  path: "docs/store/header/product-page-header.png")
// Search results image: 3:2. Its safe area is nearly as wide as the canvas, so the backdrop goes above and below.
drawBanner(
  width: 3840, height: 2560, safe: CGRect(x: 836, y: 765, width: 2168, height: 1030),
  drift: [
    Drift("Renew home insurance", x: -0.6, y: 0.74, tilt: -5, alpha: 0.5),
    Drift("Pick up dry cleaning", x: 0.04, y: 0.62, tilt: 3, alpha: 0.34),
    Drift("Reply to Dana", x: 0.62, y: 0.72, tilt: 5, alpha: 0.5),
    Drift("Water the plants", done: true, x: -0.56, y: -0.66, tilt: 4, alpha: 0.42),
    Drift("Plan dinner with Priya", x: 0.08, y: -0.8, tilt: -3, alpha: 0.34),
    Drift("Return library books", done: true, x: 0.64, y: -0.64, tilt: -4, alpha: 0.42),
  ],
  path: "docs/store/header/search-results.png")
