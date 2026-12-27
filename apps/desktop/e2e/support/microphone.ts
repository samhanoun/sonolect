import type { Page } from "@playwright/test";

type Hooks = {
  __sonolectE2eLoud: (loud: boolean) => void;
  __sonolectE2eUnplug: () => void;
};

/**
 * Puts a tone in the place of the microphone, which a test can make silent
 * or take away. Call it before the page opens.
 */
export function installMicrophone(page: Page, loud = true) {
  return page.addInitScript((loud) => {
    const volumes = new Set<GainNode>();
    const tracks = new Set<MediaStreamTrack>();
    let level = loud ? 0.4 : 0;
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const tone = context.createOscillator();
      const volume = context.createGain();
      const out = context.createMediaStreamDestination();
      volume.gain.value = level;
      tone.connect(volume).connect(out);
      tone.start();
      volumes.add(volume);
      for (const track of out.stream.getTracks()) tracks.add(track);
      return out.stream;
    };
    Object.assign(window, {
      __sonolectE2eLoud: (on: boolean) => {
        level = on ? 0.4 : 0;
        for (const volume of volumes) volume.gain.value = level;
      },
      // As the browser does it: the track ends, and goes on as silence.
      __sonolectE2eUnplug: () => {
        for (const volume of volumes) volume.gain.value = 0;
        for (const track of tracks) {
          if (track.readyState === "ended") continue;
          track.stop();
          track.dispatchEvent(new Event("ended"));
        }
      },
    } satisfies Hooks);
  }, loud);
}

export function microphoneIsLoud(page: Page, loud: boolean) {
  return page.evaluate(
    (loud) =>
      (window as unknown as typeof window & Hooks).__sonolectE2eLoud(loud),
    loud,
  );
}

export function unplugMicrophone(page: Page) {
  return page.evaluate(() =>
    (window as unknown as typeof window & Hooks).__sonolectE2eUnplug(),
  );
}
