import * as THREE from "three";

/**
 * Clock-shaped adapter over THREE.Timer for tests and local tooling.
 * Production builds rewrite three's own Clock via the Vite plugin in
 * vite.config.ts so @react-three/fiber keeps calling `new THREE.Clock()`
 * without the r183 deprecation warning.
 */
export class TimerClock {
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

/** Source fragment Vite injects into three's bundled Clock class. */
export const TIMER_CLOCK_BUNDLE_REPLACEMENT = `
class Clock {
	constructor( autoStart = true ) {
		this.autoStart = autoStart;
		this.startTime = 0;
		this.oldTime = 0;
		this.elapsedTime = 0;
		this.running = false;
		this._timer = new Timer();
	}
	start() {
		this._timer = new Timer();
		this._timer.update( performance.now() );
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
		let diff = 0;
		if ( this.autoStart && ! this.running ) {
			this.start();
			return 0;
		}
		if ( this.running ) {
			this._timer.update( performance.now() );
			diff = this._timer.getDelta();
			this.oldTime = performance.now();
			this.elapsedTime += diff;
		}
		return diff;
	}
}
`;
