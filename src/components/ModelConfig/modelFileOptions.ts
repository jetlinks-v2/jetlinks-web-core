export const modelBusinessTypes = [
  ['object_detection', 'businessTypeOptionObjectDetection'],
  ['pose_detection', 'businessTypeOptionPoseDetection'],
  ['face_embedding', 'businessTypeOptionFaceEmbedding'],
  ['ocr_text', 'businessTypeOptionOcrText'],
] as const

export const modelAlgorithms = [
  ['yolo', 'modelBusinessOptionYolo'],
  ['yolo_pose', 'modelBusinessOptionYoloPose'],
  ['retinaface', 'modelBusinessOptionRetinaface'],
  ['resnet50', 'modelBusinessOptionResnet50'],
  ['deim', 'modelBusinessOptionDeim'],
] as const

export const modelFileFormats = ['plan', 'onnx', 'bin', 'rknn', 'bmodel', 'om'] as const
