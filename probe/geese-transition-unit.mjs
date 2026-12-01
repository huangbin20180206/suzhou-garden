// Pure directional transition tests for seasonal goose migration; no browser / renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GOOSE_TURN_SECONDS, createGooseDirectionState, stepGooseDirection } from '../src/08e-birds.js';

const near = (actual, expected, eps = 1e-9) => assert.ok(Math.abs(actual - expected) <= eps, `${actual} ≉ ${expected}`);

test('season retarget keeps current velocity and heading continuous at the change frame', () => {
  const state = createGooseDirectionState(1);
  const speed0 = state.velocitySign;
  const heading0 = state.headingAngle;
  stepGooseDirection(state, -1, 0);
  assert.equal(state.targetSign, -1);
  near(state.velocitySign, speed0);
  near(state.headingAngle, heading0);
  assert.equal(state.turning, true);
});

test('flight velocity decelerates, reaches zero mid-turn, then accelerates the other way over three seconds', () => {
  const state = createGooseDirectionState(1);
  stepGooseDirection(state, -1, 0.75);
  assert.ok(state.velocitySign > 0, 'must still be travelling east early in the turn');
  assert.ok(state.headingAngle < 0 && state.headingAngle > -Math.PI / 2, 'heading should turn gradually');

  stepGooseDirection(state, -1, 0.75);
  near(state.velocitySign, 0);
  near(state.headingAngle, -Math.PI / 2);

  stepGooseDirection(state, -1, 0.75);
  assert.ok(state.velocitySign < 0, 'must travel west after crossing zero');
  assert.ok(state.headingAngle < -Math.PI / 2 && state.headingAngle > -Math.PI);

  stepGooseDirection(state, -1, 0.75);
  near(state.velocitySign, -1);
  near(Math.abs(state.headingAngle), Math.PI);
  assert.equal(state.turning, false);
  near(state.elapsed, GOOSE_TURN_SECONDS);
});

test('retargeting during a turn starts from the current speed and heading, without a jump', () => {
  const state = createGooseDirectionState(1);
  stepGooseDirection(state, -1, 1.1);
  const speed = state.velocitySign, heading = state.headingAngle;
  stepGooseDirection(state, 1, 0);
  near(state.velocitySign, speed);
  near(state.headingAngle, heading);
  assert.equal(state.targetSign, 1);
  stepGooseDirection(state, 1, 0.2);
  assert.ok(state.velocitySign > speed, 'velocity should smoothly resume the original direction');
});

test('invalid/zero direction requests normalize deterministically to west/east signs', () => {
  const east = createGooseDirectionState(0);
  assert.equal(east.targetSign, 1);
  const state = createGooseDirectionState(-1);
  assert.equal(state.targetSign, -1);
  stepGooseDirection(state, 0, 0.1);
  assert.equal(state.targetSign, 1);
});
