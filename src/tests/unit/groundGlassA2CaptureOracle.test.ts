import {describe,expect,it} from 'vitest';
import {evaluateCapturedResetCell} from '../../../scripts/ground-glass-a2/assess-reset.mjs';
import {depth01FromViewDepthMm,parallelThinLensSignedCoCDiameterMm} from '../../../scripts/ground-glass-a2/optical-reference.mjs';

describe('A2 capture to independent reset oracle',()=>{
  const o={attachmentDepthBits:24,depthEncoding:'rgb24-normalized',nearM:.01,farM:18,pose:{forwardWorld:[0,0,1]},cameraState:{frontTiltDeg:0,frontSwingDeg:0,rearTiltDeg:0,rearSwingDeg:0,cameraBodyPitchDeg:0,focusMode:'finite',focalLengthMm:150,aperture:11,focusDistanceMm:9500},preparation:{lens:{centerWorldM:{x:0,y:0,z:0},planeNormal:{x:0,y:0,z:1}},optics:{}}};
  const c={kind:'hero',hitWorldM:[0,0,9.5],rayOriginWorldM:[0,0,0],rayDirectionWorld:[0,0,1],normalizedDepth:depth01FromViewDepthMm(9500,10,18000),cocRgbaHalfFloat:[parallelThinLensSignedCoCDiameterMm({focalLengthMm:150,apertureFNumber:11,objectDistanceMm:9500,focusDistanceMm:9500}),0,0,0]};
  it('converts actual metre-valued capture inputs into the independent millimetre oracle',()=>{expect(evaluateCapturedResetCell(o,c)).toMatchObject({accepted:true,depthAccepted:true,cocAccepted:true});});
  it('requires actual parallel film normal and focused conjugate for sampled-float evidence',()=>{
    const image=150*9500/(9500-150);
    const source={...o,depthEncoding:'float32-bits-rgba8-le',preparation:{...o.preparation,
      film:{planeNormal:{x:0,y:0,z:1},planePointWorldM:{x:0,y:0,z:-image/1000}},optics:{imageDistanceMm:image}}};
    const cell={...c,triangleWorldM:[[0,0,9.5],[1,0,9.5],[0,1,9.5]],sampledDepthBits:0};
    const run=(capture: unknown)=>evaluateCapturedResetCell(capture,cell);
    expect(()=>run({...source,preparation:{...source.preparation,film:{...source.preparation.film,planeNormal:{x:0,y:0.1,z:1}}}})).toThrow(/Film normal/);
    expect(()=>run({...source,preparation:{...source.preparation,film:{...source.preparation.film,planePointWorldM:{x:0,y:0,z:-.2}}}})).toThrow(/Film position/);
    expect(()=>run({...source,preparation:{...source.preparation,optics:{imageDistanceMm:image+1}}})).toThrow(/Film position/);
    expect(()=>run({...source,preparation:{...source.preparation,film:undefined}})).toThrow(/Missing finite/);
  });
  it('rejects wrong depth and refuses tilted or clipped witnesses',()=>{
    expect(evaluateCapturedResetCell(o,{...c,normalizedDepth:0.99}).accepted).toBe(false);
    expect(()=>evaluateCapturedResetCell({...o,cameraState:{...o.cameraState,frontTiltDeg:2}},c)).toThrow(/Parallel/);
    expect(()=>evaluateCapturedResetCell(o,{...c,kind:'clipped'})).toThrow(/interior/);
  });
});
