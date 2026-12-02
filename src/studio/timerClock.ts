import * as THREE from "three";

/**
 * Clock-shaped adapter over THREE.Timer.
 * @react-three/fiber still constructs `new THREE.Clock()` for its render loop.
 * Pinning this adapter onto `THREE.Clock` before the canvas loads keeps R3F
 * behavior identical while avoiding the r183 deprecation warning.
 */
class TimerClock {
  autoStart: boolean;
  startTime = 0;
  oldTime = 0;
  elapsedTime = 0;
  running = false;
  private timer = new THREE.Timer();

  constructor(autoStart = true) {
    this.autoStart = autoStart;
  }

  start() {
    this.timer = new THREE.Timer();
    this.timer.update(performance.now());
    this.startTime = performance.now();
    this.oldTime = this.startTime;
    this.elapsedTime = 0;
    this.running = true;
  }

  stop() {
    this.getElapsedTime();
    this.running = false;
    this.autoStart = false;
  }

  getElapsedTime() {
    this.getDelta();
    return this.elapsedTime;
  }

  getDelta() {
    if (this.autoStart && !this.running) {
      this.start();
      return 0;
    }
    if (!this.running) return 0;
    this.timer.update(performance.now());
    const diff = this.timer.getDelta();
    this.oldTime = performance.now();
    this.elapsedTime += diff;
    return diff;
  }
}

const three = THREE as typeof THREE & { Clock: typeof TimerClock };
three.Clock = TimerClock;
