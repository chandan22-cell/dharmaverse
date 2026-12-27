import assert from "node:assert/strict";
import test from "node:test";
import { countCombinations, formatSpecialistDirective, loadMatrix, routeSpecialist } from "./specialist-router.mjs";

test("specialist matrix expands cleanly to 10,000 addressable specialists", () => {
  const matrix = loadMatrix();
  assert.equal(matrix.roles.length, 100);
  assert.equal(matrix.lenses.length, 10);
  assert.equal(matrix.modes.length, 10);
  assert.equal(countCombinations(matrix), 10000);
});

test("routeSpecialist enforces strict Treta and Dvapara Yuga separation", () => {
  const dvapara = routeSpecialist("Dvapara Yuga Mahabharata Vyuha formation Kurukshetra projectile");
  assert.notEqual(dvapara.role.yuga, "treta");
  const treta = routeSpecialist("Treta Yuga Ramayana Vanara archery cadence Lanka");
  assert.notEqual(treta.role.yuga, "dvapara");
});

test("routeSpecialist directs shader/texture tickets to relevant roles and formats directive", () => {
  const routed = routeSpecialist("src/game/textures.ts procedural divine sprite atlas low VRAM shader");
  assert.equal(routed.poolSize, 10000);
  const directive = formatSpecialistDirective(routed);
  assert.match(directive, /10000 composable pool/);
  assert.match(directive, /0\.5 GB AMD Radeon iGPU/);
});