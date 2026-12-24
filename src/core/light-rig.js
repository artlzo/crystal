import * as THREE from 'three';

// crystals sparkle best under crisp lights that stay put; round shapes look real under soft, big lights you move around
const LDEF = {
  crystal:{uLight:1, uSoft:.12, uRim:1, uFill:0, mode:'turntable'},
  round:{uLight:1, uSoft:.3, uRim:.25, uFill:.2, mode:'orbit'},
};
// Turn the lights: az and el in degrees, plus a pitch and yaw in radians when they follow the object.
// Glass reads the turn from its own uniforms, solid materials from the scene's baked studio.
const _e = new THREE.Euler(), _r = new THREE.Matrix4(), _o = new THREE.Matrix4(), _t = new THREE.Matrix4();
function pointLights(lights, scene, {az = 0, el = 0, pitch = 0, yaw = 0}){
  _r.makeRotationFromEuler(_e.set(-el * Math.PI / 180, az * Math.PI / 180, 0, 'YXZ'));
  if (pitch || yaw) { _o.makeRotationFromEuler(_e.set(pitch, yaw, 0, 'XYZ')); _r.premultiply(_o); }
  _t.copy(_r).transpose();
  lights.uLightRot.value.setFromMatrix4(_t);
  _e.setFromRotationMatrix(_t, 'XYZ');
  scene.environmentRotation.set(-_e.x, -_e.y, -_e.z, 'XYZ');
}

export {LDEF, pointLights};
