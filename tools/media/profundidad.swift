// Profundidad relativa (disparidad: más = más cerca) de una foto, con el modelo CoreML de Apple. Todo local.
import CoreML; import CoreImage; import Foundation; import ImageIO
let a = CommandLine.arguments
let url = try MLModel.compileModel(at: URL(fileURLWithPath: a[1]))
let cfg = MLModelConfiguration(); cfg.computeUnits = .all
let m = try MLModel(contentsOf: url, configuration: cfg)
print(m.modelDescription.inputDescriptionsByName, m.modelDescription.outputDescriptionsByName)
let ent = m.modelDescription.inputDescriptionsByName.first!, c = ent.value.imageConstraint!
let sal = m.modelDescription.outputDescriptionsByName.first!.key
for par in stride(from: 2, to: a.count - 1, by: 2) {
  let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[par]) as CFURL, nil)!
  let img = CGImageSourceCreateImageAtIndex(src, 0, nil)!
  // el tamaño admitido más parecido a la proporción de la foto
  let r = Double(img.width) / Double(img.height)
  let v = try MLFeatureValue(cgImage: img, constraint: c, options: [.cropAndScale: 2 /* scaleFill */])
  let o = try m.prediction(from: MLDictionaryFeatureProvider(dictionary: [ent.key: v]))
  let f = o.featureValue(for: sal)!
  var w = 0, h = 0; var d = [Float]()
  if let pb = f.imageBufferValue {
    CVPixelBufferLockBaseAddress(pb, .readOnly); w = CVPixelBufferGetWidth(pb); h = CVPixelBufferGetHeight(pb)
    let fila = CVPixelBufferGetBytesPerRow(pb), b = CVPixelBufferGetBaseAddress(pb)!
    let t = CVPixelBufferGetPixelFormatType(pb)
    for y in 0..<h { for x in 0..<w { let p = b + y * fila
      if t == kCVPixelFormatType_OneComponent16Half { d.append(Float(p.assumingMemoryBound(to: Float16.self)[x])) }
      else if t == kCVPixelFormatType_OneComponent8 { d.append(Float(p.assumingMemoryBound(to: UInt8.self)[x]) / 255) }
      else { d.append(p.assumingMemoryBound(to: Float.self)[x]) } } }
  } else if let ma = f.multiArrayValue { h = ma.shape[ma.shape.count-2].intValue; w = ma.shape.last!.intValue; for i in 0..<ma.count { d.append(ma[i].floatValue) } }
  print(a[par], "proporción", r, "salida", w, h, d.min()!, d.max()!)
  var hd = "\(w) \(h)\n".data(using: .utf8)!; d.withUnsafeBufferPointer { hd.append(Data(buffer: $0)) }
  try hd.write(to: URL(fileURLWithPath: a[par+1]))
}
