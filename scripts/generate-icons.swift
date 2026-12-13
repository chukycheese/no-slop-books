import AppKit
import Foundation

// Usage: swift scripts/generate-icons.swift <source-png> <extension-icons-dir> <store-icon-128-path>
let args = CommandLine.arguments
guard args.count == 4 else {
    fputs("Usage: generate-icons.swift <source-png> <extension-icons-dir> <store-icon-128-path>\n", stderr)
    exit(1)
}

let srcPath = args[1]
let outDir = args[2]
let storeIconPath = args[3]

guard let srcImage = NSImage(contentsOfFile: srcPath),
      let cgImage = srcImage.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
    fputs("Failed to load source image at \(srcPath)\n", stderr)
    exit(1)
}

let width = cgImage.width
let height = cgImage.height
let bytesPerPixel = 4
let bytesPerRow = width * bytesPerPixel
let colorSpace = CGColorSpaceCreateDeviceRGB()

var pixels = [UInt8](repeating: 0, count: height * bytesPerRow)
guard let ctx = CGContext(
    data: &pixels,
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: bytesPerRow,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
) else {
    fputs("Failed to create CGContext\n", stderr)
    exit(1)
}
ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))

@inline(__always)
func isNearWhite(_ idx: Int) -> Bool {
    let r = Int(pixels[idx])
    let g = Int(pixels[idx + 1])
    let b = Int(pixels[idx + 2])
    let a = Int(pixels[idx + 3])
    if a == 0 { return true }
    // Un-premultiply if needed; exterior background is ~250-255 white
    return r > 230 && g > 230 && b > 230
}

// Flood-fill BFS from the 4 corners over exterior near-white pixels only
var visited = [Bool](repeating: false, count: width * height)
var exterior = [Bool](repeating: false, count: width * height)
var queue = [Int]()
queue.reserveCapacity(width * 4)

let seeds = [0, width - 1, (height - 1) * width, height * width - 1]
for s in seeds {
    if isNearWhite(s * 4) && !visited[s] {
        visited[s] = true
        exterior[s] = true
        queue.append(s)
    }
}

var head = 0
while head < queue.count {
    let pos = queue[head]
    head += 1
    let x = pos % width
    let y = pos / width

    if x > 0 {
        let n = pos - 1
        if !visited[n] && isNearWhite(n * 4) {
            visited[n] = true
            exterior[n] = true
            queue.append(n)
        }
    }
    if x + 1 < width {
        let n = pos + 1
        if !visited[n] && isNearWhite(n * 4) {
            visited[n] = true
            exterior[n] = true
            queue.append(n)
        }
    }
    if y > 0 {
        let n = pos - width
        if !visited[n] && isNearWhite(n * 4) {
            visited[n] = true
            exterior[n] = true
            queue.append(n)
        }
    }
    if y + 1 < height {
        let n = pos + width
        if !visited[n] && isNearWhite(n * 4) {
            visited[n] = true
            exterior[n] = true
            queue.append(n)
        }
    }
}

// Zero out exterior pixels and feather 1px anti-aliased edge adjacent to exterior
for y in 0..<height {
    for x in 0..<width {
        let pos = y * width + x
        let idx = pos * 4
        if exterior[pos] {
            pixels[idx] = 0
            pixels[idx + 1] = 0
            pixels[idx + 2] = 0
            pixels[idx + 3] = 0
            continue
        }
        // Check 4-neighbors for exterior touch
        let touchesExt = (x > 0 && exterior[pos - 1]) ||
                         (x + 1 < width && exterior[pos + 1]) ||
                         (y > 0 && exterior[pos - width]) ||
                         (y + 1 < height && exterior[pos + width])
        if touchesExt {
            let lum = (Int(pixels[idx]) + Int(pixels[idx + 1]) + Int(pixels[idx + 2])) / 3
            if lum > 170 {
                // Soften bright anti-aliased halo pixel
                let factor = max(0.0, min(1.0, Double(255 - lum) / 90.0))
                let newA = UInt8(Double(pixels[idx + 3]) * factor)
                pixels[idx] = UInt8(Double(pixels[idx]) * factor)
                pixels[idx + 1] = UInt8(Double(pixels[idx + 1]) * factor)
                pixels[idx + 2] = UInt8(Double(pixels[idx + 2]) * factor)
                pixels[idx + 3] = newA
            }
        }
    }
}

// Compute tight bounding box of non-transparent squircle
var minX = width, minY = height, maxX = -1, maxY = -1
for y in 0..<height {
    for x in 0..<width {
        let a = pixels[(y * width + x) * 4 + 3]
        if a > 12 {
            if x < minX { minX = x }
            if x > maxX { maxX = x }
            if y < minY { minY = y }
            if y > maxY { maxY = y }
        }
    }
}

guard maxX >= minX, maxY >= minY else {
    fputs("No opaque pixels found after flood-fill\n", stderr)
    exit(1)
}

guard let cleanCG = ctx.makeImage(),
      let croppedCG = cleanCG.cropping(to: CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1)) else {
    fputs("Failed to crop cleaned icon\n", stderr)
    exit(1)
}

try FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true)

func writeResizedPNG(size: Int, padding: CGFloat, destPath: String) {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: size,
        pixelsHigh: size,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else {
        fputs("Failed to create bitmap rep for \(size)x\(size)\n", stderr)
        exit(1)
    }
    rep.size = NSSize(width: size, height: size)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    NSGraphicsContext.current?.imageInterpolation = .high
    NSColor.clear.setFill()
    NSRect(x: 0, y: 0, width: size, height: size).fill()

    let side = CGFloat(size) - padding * 2.0
    let targetRect = NSRect(x: padding, y: padding, width: side, height: side)
    let nsImg = NSImage(cgImage: croppedCG, size: NSSize(width: croppedCG.width, height: croppedCG.height))
    nsImg.draw(in: targetRect, from: .zero, operation: .sourceOver, fraction: 1.0)
    NSGraphicsContext.restoreGraphicsState()

    guard let pngData = rep.representation(using: .png, properties: [:]) else {
        fputs("Failed to encode PNG for \(destPath)\n", stderr)
        exit(1)
    }
    do {
        try pngData.write(to: URL(fileURLWithPath: destPath))
    } catch {
        fputs("Failed to write \(destPath): \(error)\n", stderr)
        exit(1)
    }
}

writeResizedPNG(size: 16, padding: 0.5, destPath: "\(outDir)/icon16.png")
writeResizedPNG(size: 32, padding: 1.0, destPath: "\(outDir)/icon32.png")
writeResizedPNG(size: 48, padding: 2.0, destPath: "\(outDir)/icon48.png")
writeResizedPNG(size: 128, padding: 10.0, destPath: "\(outDir)/icon128.png")
try? FileManager.default.removeItem(atPath: storeIconPath)
try FileManager.default.copyItem(atPath: "\(outDir)/icon128.png", toPath: storeIconPath)

print("Generated transparent icons (cropped squircle \(croppedCG.width)x\(croppedCG.height))")
