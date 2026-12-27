import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ModelSlot =
  | 'player'
  | 'chariot'
  | 'boss_treta'
  | 'boss_dvapara'
  | 'lanka_keep';

export interface SlotSpec {
  file: string;
  targetHeight: number;
  rotationY?: number;
}

/**
 * Strictly separated Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) slots.
 * Drop sculpted .glb files into public/models/ with these exact filenames.
 */
export const MODEL_SLOTS: Record<ModelSlot, SlotSpec> = {
  player: { file: 'models/player.glb', targetHeight: 2.2, rotationY: 0 },
  chariot: { file: 'models/chariot.glb', targetHeight: 2.9, rotationY: 0 },
  boss_treta: { file: 'models/boss-treta.glb', targetHeight: 5.4, rotationY: 0 },
  boss_dvapara: { file: 'models/boss-dvapara.glb', targetHeight: 5.2, rotationY: 0 },
  lanka_keep: { file: 'models/lanka-keep.glb', targetHeight: 24.0, rotationY: 0 },
};

const loader = new GLTFLoader();
const gltfCache = new Map<ModelSlot, Promise<THREE.Group | null>>();
const existsCache = new Map<string, Promise<boolean>>();

function resolveUrl(relPath: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${base}${relPath.replace(/^\/+/, '')}`;
}

async function assetExists(url: string): Promise<boolean> {
  if (!existsCache.has(url)) {
    const p = fetch(url, { method: 'HEAD' })
      .then((res) => res.ok && !(res.headers.get('content-type') || '').includes('text/html'))
      .catch(() => false);
    existsCache.set(url, p);
  }
  return existsCache.get(url)!;
}

function normalizeModel(root: THREE.Group, spec: SlotSpec): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = '__dv_glb_wrapper';
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.001 ? spec.targetHeight / size.y : 1;
  root.scale.multiplyScalar(scale);
  root.position.set(
    -center.x * scale,
    -box.min.y * scale,
    -center.z * scale,
  );
  if (spec.rotationY) {
    root.rotation.y = spec.rotationY;
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  wrapper.add(root);
  return wrapper;
}

export function loadSlotModel(slot: ModelSlot): Promise<THREE.Group | null> {
  const cached = gltfCache.get(slot);
  if (cached) {
    return cached.then((tpl) => (tpl ? tpl.clone(true) : null));
  }

  const spec = MODEL_SLOTS[slot];
  const url = resolveUrl(spec.file);

  const promise = assetExists(url).then((ok) => {
    if (!ok) return null;
    return new Promise<THREE.Group | null>((resolve) => {
      loader.load(
        url,
        (gltf: GLTF) => {
          resolve(normalizeModel(gltf.scene, spec));
        },
        undefined,
        () => resolve(null),
      );
    });
  });

  gltfCache.set(slot, promise);
  return promise.then((tpl) => (tpl ? tpl.clone(true) : null));
}

/**
 * Attempts to load a sculpted .glb for `slot`. If found, hides all existing
 * procedural children in `targetGroup` and mounts the normalized .glb cleanly.
 * If missing, leaves the procedural fallback untouched with zero console noise.
 */
export async function trySwapWithModel(
  slot: ModelSlot,
  targetGroup: THREE.Group,
  onLoaded?: (model: THREE.Group) => void,
): Promise<boolean> {
  const model = await loadSlotModel(slot);
  if (!model) return false;

  targetGroup.children.forEach((child) => {
    if (!child.name.startsWith('__dv_glb_')) {
      child.visible = false;
    }
  });
  model.name = `__dv_glb_${slot}`;
  targetGroup.add(model);
  onLoaded?.(model);
  return true;
}

export function clearModelCache(): void {
  gltfCache.clear();
  existsCache.clear();
}