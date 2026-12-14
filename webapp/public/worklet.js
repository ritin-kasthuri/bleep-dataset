// AudioWorkletProcessor: captures mono Float32 frames and streams them to the
// main thread. Runs on the audio render thread, isolated from UI work, so
// framework re-renders / layout cannot drop samples.
//
// We copy each 128-sample render quantum and post it. For a 2.5 s take that is
// ~938 messages — cheap. The main thread concatenates and trims to an exact
// sample count, so capture length is sample-accurate regardless of UI jank.

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.capturing = false;
    this.port.onmessage = (e) => {
      if (e.data === 'start') this.capturing = true;
      else if (e.data === 'stop') this.capturing = false;
    };
  }

  process(inputs) {
    const input = inputs[0];
    // Channel 0 only (mono). If the mic is silent the array may be empty.
    if (this.capturing && input && input[0]) {
      // Copy: the underlying buffer is reused by the engine after process().
      this.port.postMessage(input[0].slice(0));
    }
    return true; // keep processor alive
  }
}

registerProcessor('bleep-capture', CaptureProcessor);
