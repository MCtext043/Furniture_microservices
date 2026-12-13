import { mesh } from "./ModelParts.js";

let reflecting = false;
let studioMap;

// A neutral window reflection for thumbnails, where there is no room to render.
function studioReflection() {
  if (studioMap) return studioMap;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const sky = ctx.createLinearGradient(0, 0, 124, 256);
  for (const [k, color] of [
    [0, "#a3b6c1"],
    [0.38, "#e3eaed"],
    [0.4, "#fff"],
    [0.55, "#dee6e8"],
    [0.56, "#b6c3ca"],
    [0.77, "#d1d2cd"],
    [1, "#87959c"],
  ]) {
    sky.addColorStop(k, color);
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 256);
  studioMap = new THREE.CanvasTexture(canvas);
  studioMap.colorSpace = THREE.SRGBColorSpace;
  return studioMap;
}

export function mirror(g, w, h, x, y, z) {
  const mat = new THREE.MeshBasicMaterial({ map: studioReflection(), color: 0xe9f3f5, toneMapped: false });
  const panel = mesh(g, mat, new THREE.PlaneGeometry(w, h), x, y, z);
  panel.name = "mirror";
  let target;
  const virtual = new THREE.PerspectiveCamera();
  mat.addEventListener("dispose", () => target?.dispose());
  panel.onBeforeRender = (renderer, scene, camera) => {
    if (!scene.userData.plannerRoom || reflecting || !camera.isPerspectiveCamera) return;
    const eye = panel.worldToLocal(camera.getWorldPosition(new THREE.Vector3()));
    if (eye.z < 1 || eye.z > 30000) return;
    if (!target) {
      const scale = 512 / Math.max(w, h);
      target = new THREE.WebGLRenderTarget(Math.max(32, Math.round(w * scale)), Math.max(32, Math.round(h * scale)));
      target.texture.repeat.x = -1;
      target.texture.offset.x = 1;
      mat.map = target.texture;
    }
    // Project the four mirror edges from the eye behind the plane. Using
    // the mirror itself as the near plane clips objects behind the cabinet.
    virtual.position.copy(panel.localToWorld(new THREE.Vector3(eye.x, eye.y, -eye.z)));
    panel.getWorldQuaternion(virtual.quaternion);
    virtual.rotateY(Math.PI);
    const near = eye.z + 1;
    virtual.projectionMatrix.makePerspective(eye.x - w / 2, eye.x + w / 2, h / 2 - eye.y, -h / 2 - eye.y, near, 60000);
    virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
    const previous = renderer.getRenderTarget();
    reflecting = true;
    panel.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, virtual);
    } finally {
      renderer.setRenderTarget(previous);
      panel.visible = true;
      reflecting = false;
    }
  };
  return panel;
}
