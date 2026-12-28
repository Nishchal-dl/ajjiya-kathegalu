// Starts the stand-in for Sarvam that the Worker tests share. They control it with `standInAt()`.
import { startStandIn } from '../stand-in/index.js';

/** @param {import('vitest/node').TestProject} project */
export default async function start(project) {
  const standIn = await startStandIn();
  project.provide('standIn', standIn.address);
  return standIn.close;
}
