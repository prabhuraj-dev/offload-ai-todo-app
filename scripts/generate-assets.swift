// Draws every icon and splash image in assets/ from code, so the artwork is reproducible.
// Run from the repo root: swift scripts/generate-assets.swift

import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size: CGFloat = 1024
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

func makeContext(opaque: Bool, pixels: Int = Int(size)) -> CGContext {
  let info = opaque ? CGImageAlphaInfo.noneSkipLast : CGImageAlphaInfo.premultipliedLast
  let ctx = CGContext(
    data: nil, width: pixels, height: pixels, bitsPerComponent: 8, bytesPerRow: 0, space: space,
    bitmapInfo: info.rawValue)!
  ctx.scaleBy(x: CGFloat(pixels) / size, y: CGFloat(pixels) / size)
  ctx.interpolationQuality = .high
  ctx.setAllowsAntialiasing(true)
  return ctx
}

func save(_ ctx: CGContext, _ name: String) {
  let url = URL(fileURLWithPath: "assets/\(name)")
  let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil)
  precondition(CGImageDestinationFinalize(dest), "could not write \(name)")
  print("wrote assets/\(name)")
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

/// The aurora: the same violet, pink and blue light the app floats its glass on.
func drawBackground(_ ctx: CGContext) {
  linear(ctx, [color(0x8468FF), color(0x5A3CF0), color(0x4426CC)], from: CGPoint(x: 0, y: size), to: CGPoint(x: size, y: 0))
  glow(ctx, 0xFF7DB8, 0.95, at: CGPoint(x: size * 0.92, y: size * 0.94), radius: size * 0.72)
  glow(ctx, 0x52C4FF, 0.9, at: CGPoint(x: size * 0.04, y: size * 0.08), radius: size * 0.7)
  glow(ctx, 0xA892FF, 0.5, at: CGPoint(x: size * 0.12, y: size * 0.95), radius: size * 0.55)
}

func checkPath(center: CGPoint, scale: CGFloat) -> CGPath {
  let path = CGMutablePath()
  path.move(to: CGPoint(x: center.x - 138 * scale, y: center.y - 2 * scale))
  path.addLine(to: CGPoint(x: center.x - 44 * scale, y: center.y - 96 * scale))
  path.addLine(to: CGPoint(x: center.x + 138 * scale, y: center.y + 98 * scale))
  return path
}

/// A frosted glass disc holding a check: one thing set down, done.
func drawGlyph(_ ctx: CGContext, scale: CGFloat = 1, tint: Bool = true) {
  let center = CGPoint(x: size / 2, y: size / 2)
  let radius = 306 * scale
  let disc = CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)

  // Soft shadow under the disc, kept out of its translucent interior.
  ctx.saveGState()
  ctx.addRect(CGRect(x: -size, y: -size, width: size * 3, height: size * 3))
  ctx.addEllipse(in: disc)
  ctx.clip(using: .evenOdd)
  ctx.setShadow(offset: CGSize(width: 0, height: -26 * scale), blur: 70 * scale, color: color(0x22107A, 0.45))
  ctx.setFillColor(color(0x22107A))
  ctx.fillEllipse(in: disc)
  ctx.restoreGState()

  // The glass body: brighter at the top where the light lands.
  ctx.saveGState()
  ctx.addEllipse(in: disc)
  ctx.clip()
  linear(
    ctx, [color(0xFFFFFF, 0.46), color(0xFFFFFF, 0.2), color(0xFFFFFF, 0.12)],
    from: CGPoint(x: center.x - radius * 0.4, y: center.y + radius),
    to: CGPoint(x: center.x + radius * 0.4, y: center.y - radius))
  glow(ctx, 0xFFFFFF, 0.3, at: CGPoint(x: center.x - radius * 0.35, y: center.y + radius * 0.55), radius: radius * 0.9)
  ctx.restoreGState()

  // The rim catches light on the upper left and fades on the lower right.
  ctx.saveGState()
  ctx.addEllipse(in: disc.insetBy(dx: 4 * scale, dy: 4 * scale))
  ctx.setLineWidth(8 * scale)
  ctx.replacePathWithStrokedPath()
  ctx.clip()
  linear(
    ctx, [color(0xFFFFFF, 0.98), color(0xFFFFFF, 0.5), color(0xFFFFFF, 0.22)],
    from: CGPoint(x: disc.minX, y: disc.maxY), to: CGPoint(x: disc.maxX, y: disc.minY))
  ctx.restoreGState()

  // The check.
  ctx.saveGState()
  if tint {
    ctx.setShadow(offset: CGSize(width: 0, height: -12 * scale), blur: 28 * scale, color: color(0x2A1590, 0.38))
  }
  ctx.addPath(checkPath(center: center, scale: scale))
  ctx.setStrokeColor(color(0xFFFFFF))
  ctx.setLineWidth(74 * scale)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)
  ctx.strokePath()
  ctx.restoreGState()
}

func clipToSquircle(_ ctx: CGContext) {
  let radius = size * 0.2237
  ctx.addPath(
    CGPath(
      roundedRect: CGRect(x: 0, y: 0, width: size, height: size), cornerWidth: radius, cornerHeight: radius,
      transform: nil))
  ctx.clip()
}

// App Store and home screen icon: full bleed, no transparency.
do {
  let ctx = makeContext(opaque: true)
  drawBackground(ctx)
  drawGlyph(ctx)
  save(ctx, "icon.png")
}

// Splash mark: the icon as a rounded tile on the launch background.
do {
  let ctx = makeContext(opaque: false)
  clipToSquircle(ctx)
  drawBackground(ctx)
  drawGlyph(ctx)
  save(ctx, "splash-icon.png")
}

// Android adaptive icon layers. The foreground stays inside the safe zone.
do {
  let background = makeContext(opaque: true)
  drawBackground(background)
  save(background, "android-icon-background.png")

  let foreground = makeContext(opaque: false)
  drawGlyph(foreground, scale: 0.62)
  save(foreground, "android-icon-foreground.png")

  let mono = makeContext(opaque: false)
  let center = CGPoint(x: size / 2, y: size / 2)
  mono.addPath(checkPath(center: center, scale: 0.62))
  mono.setStrokeColor(color(0xFFFFFF))
  mono.setLineWidth(74 * 0.62)
  mono.setLineCap(.round)
  mono.setLineJoin(.round)
  mono.strokePath()
  let ring: CGFloat = 306 * 0.62
  mono.setLineWidth(18)
  mono.strokeEllipse(in: CGRect(x: center.x - ring, y: center.y - ring, width: ring * 2, height: ring * 2))
  save(mono, "android-icon-monochrome.png")
}

// Web favicon.
do {
  let ctx = makeContext(opaque: false, pixels: 96)
  clipToSquircle(ctx)
  drawBackground(ctx)
  drawGlyph(ctx)
  save(ctx, "favicon.png")
}
