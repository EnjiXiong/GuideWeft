"""Offline fixtures from pinned upstream Python functions, not personal data."""
import ast, gzip, hashlib, json, sys
from pathlib import Path
from typing import Optional, Tuple, Literal
import numpy as np
import cv2

source = Path(sys.argv[1])
lock = json.loads(Path(sys.argv[3]).read_text())
for name, expected in lock.items():
    data=(source/name).read_bytes()
    actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
    if actual != expected: raise SystemExit('Pinned Python reference differs: '+name)
output = Path(sys.argv[2]); output.mkdir(parents=True, exist_ok=True)
ns = dict(np=np, cv2=cv2, Optional=Optional, Tuple=Tuple, Literal=Literal, MAX_STEP_CM=5)
for filename, names in {
    'constants.py': None,
    'utilities.py': ['rotation_matrix_to_euler_angles', 'euler_angles_to_rotation_matrix',
        'pitch_yaw_roll_to_gaze_vector', 'create_perspective_matrix', 'convert_uv_to_xyz',
        'estimate_camera_intrinsics', 'refine_depth_by_radial_magnitude',
        'partial_procrustes_translation_2d', 'image_shift_to_3d', 'transform_3d_to_3d', 'transform_3d_to_2d'],
    'model_based.py': ['obtain_eyepatch', 'get_head_vector', 'estimate_face_width',
        'face_reconstruction', 'estimate_gaze_origins', 'compute_ear'],
}.items():
    tree = ast.parse((source / filename).read_text())
    if names is None:
        nodes = [n for n in tree.body if isinstance(n, ast.Assign) and all(not isinstance(t, ast.Name) or t.id not in ['GIT_ROOT','PACKAGE_DIR','DEFAULT_CONFIG','MODEL_WEIGHTS','FACE_LANDMARKER_PATH','BLAZEGAZE_PATH'] for t in n.targets)]
    else:
        nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
        assert len(nodes) == len(names)
    exec(compile(ast.Module(body=nodes, type_ignores=[]), filename, 'exec'), ns)

cases = []
for i, (w,h,angles,scale,z0) in enumerate([(640,480,(0,0,0),1,60), (640,480,(13,-17,9),1,60), (1280,720,(-21,14,-11),1,47), (480,640,(8,11,23),1.03,68)]):
    # Procedural asymmetric landmarks: deliberately not a recorded face.
    t=np.arange(478,dtype=float)
    lm=np.column_stack((.5+.17*np.cos(t*2.39996), .48+.23*np.sin(t*2.39996), .03*np.sin(t*.37)))
    for idx, xyz in {4:(.51,.51,-.08),103:(.33,.28,.01),150:(.34,.72,.02),332:(.68,.3,.03),379:(.7,.7,.01),151:(.5,.31,-.02),195:(.5,.47,-.04),356:(.72,.47,.02),127:(.28,.49,.03),362:(.55,.4,-.02),263:(.65,.41,-.01),33:(.36,.39,-.01),133:(.45,.4,-.02),469:(.415,.395,-.02),471:(.385,.39,-.02),474:(.615,.405,-.02),476:(.585,.4,-.02)}.items():lm[idx]=xyz
    rt=np.eye(4); rt[:3,:3]=ns['euler_angles_to_rotation_matrix'](*angles)*scale;rt[:3,3]=[1.5,-2.75,59.25]
    y,x=np.indices((h,w)); frame=np.stack(((x*3+y)%256,(x+y*2)%256,((x//9+y//7)%2)*255),axis=-1).astype(np.uint8)
    persp=ns['create_perspective_matrix'](w/h); K=ns['estimate_camera_intrinsics'](frame)
    fw=ns['estimate_face_width'](lm[:,:2],rt)
    transform,mesh=ns['face_reconstruction'](persp,lm,fw,rt,K,w,h,z0)
    origin=ns['estimate_gaze_origins'](mesh,lm[:,:2]*[w,h])['face_origin_3d']
    patch=ns['obtain_eyepatch'](frame,lm[:,:2]*[w,h])
    (output/f'patch-{i}.rgb.gz').write_bytes(gzip.compress(patch.tobytes(),mtime=0))
    cases.append(dict(name=f'synthetic-{i}',width=w,height=h,landmarks=lm.tolist(),matrix=rt.tolist(),columnMajor=rt.flatten(order='F').tolist(),z0=z0,
        expected=dict(faceWidth=float(fw),head=ns['get_head_vector'](rt).tolist(),origin=origin.tolist(),transform=transform.tolist(),patchShape=list(patch.shape))))
record=dict(reference='RedForestAI/WebEyeTrack@75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c',numpy=np.__version__,opencv=cv2.__version__,sourceSha256={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in source.glob('*.py')},cases=cases)
(output/'fixtures.json').write_text(json.dumps(record,separators=(',',':'))+'\n')
print(json.dumps(dict(cases=len(cases),numpy=np.__version__,opencv=cv2.__version__)))
