/**
 * Background blur for the self-view.
 *
 * MediaPipe finds the person in each frame, in the browser (no video leaves
 * the device). The person is drawn sharp on a canvas over a blurred copy of
 * the same frame. The detector is several MB, so it loads on first use.
 */
import { useEffect, useState, type RefObject } from "react";
import type { Results, SelfieSegmentation } from "@mediapipe/selfie_segmentation";
import scriptUrl from "@mediapipe/selfie_segmentation/selfie_segmentation.js?url&no-inline";
import graphUrl from "@mediapipe/selfie_segmentation/selfie_segmentation.binarypb?url&no-inline";
import modelUrl from "@mediapipe/selfie_segmentation/selfie_segmentation.tflite?url&no-inline";
import landscapeModelUrl from "@mediapipe/selfie_segmentation/selfie_segmentation_landscape.tflite?url&no-inline";
import simdJsUrl from "@mediapipe/selfie_segmentation/selfie_segmentation_solution_simd_wasm_bin.js?url&no-inline";
import simdWasmUrl from "@mediapipe/selfie_segmentation/selfie_segmentation_solution_simd_wasm_bin.wasm?url&no-inline";
import wasmJsUrl from "@mediapipe/selfie_segmentation/selfie_segmentation_solution_wasm_bin.js?url&no-inline";
import wasmUrl from "@mediapipe/selfie_segmentation/selfie_segmentation_solution_wasm_bin.wasm?url&no-inline";

const FILES: Record<string, string> = {
  "selfie_segmentation.binarypb": graphUrl,
  "selfie_segmentation.tflite": modelUrl,
  "selfie_segmentation_landscape.tflite": landscapeModelUrl,
  "selfie_segmentation_solution_simd_wasm_bin.js": simdJsUrl,
  "selfie_segmentation_solution_simd_wasm_bin.wasm": simdWasmUrl,
  "selfie_segmentation_solution_wasm_bin.js": wasmJsUrl,
  "selfie_segmentation_solution_wasm_bin.wasm": wasmUrl,
};

type SegmenterClass = new (config: { locateFile: (file: string) => string }) => SelfieSegmentation;

/** The library is a classic script that puts its class on `window`, so it can't be bundled. */
function loadScript(): Promise<SegmenterClass> {
  const getClass = () => (window as unknown as { SelfieSegmentation?: SegmenterClass }).SelfieSegmentation;
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = scriptUrl;
    script.crossOrigin = "anonymous";
    script.onload = () => {
      const loaded = getClass();
      if (loaded) resolve(loaded);
      else reject(new Error("Background blur script did not load"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Background blur script did not load"));
    };
    document.head.appendChild(script);
  });
}

let segmenterPromise: Promise<SelfieSegmentation> | null = null;

function getSegmenter(): Promise<SelfieSegmentation> {
  segmenterPromise ??= loadScript()
    .then(async (Segmenter) => {
      const segmenter = new Segmenter({ locateFile: (file) => FILES[file] ?? file });
      segmenter.setOptions({ modelSelection: 0, selfieMode: false });
      await segmenter.initialize();
      return segmenter;
    })
    .catch((error) => {
      segmenterPromise = null; // allow another try
      throw error;
    });
  return segmenterPromise;
}

// The detector is shared and handles one frame at a time.
let frameInProgress: Promise<void> = Promise.resolve();

function drawFrame(canvas: HTMLCanvasElement, small: HTMLCanvasElement, { image, segmentationMask }: Results) {
  const ctx = canvas.getContext("2d");
  const smallCtx = small.getContext("2d");
  if (!ctx || !smallCtx) return;
  const { width, height } = image;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    small.width = Math.max(1, Math.round(width / 8));
    small.height = Math.max(1, Math.round(height / 8));
  }

  // Person only
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(segmentationMask, 0, 0, width, height);
  // Repeating the mask fades out areas the detector is unsure about, so
  // background details (such as text) don't show through sharp.
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(segmentationMask, 0, 0, width, height);
  ctx.drawImage(segmentationMask, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-in";
  ctx.drawImage(image, 0, 0, width, height);

  // Blurred frame behind. Safari has no canvas blur filter, so there the frame
  // is shrunk further and stretched back, which softens it in the same way.
  let sourceWidth = small.width;
  let sourceHeight = small.height;
  if ("filter" in smallCtx) {
    smallCtx.filter = "blur(3px)";
  } else {
    sourceWidth = Math.max(1, Math.round(width / 32));
    sourceHeight = Math.max(1, Math.round(height / 32));
  }
  smallCtx.drawImage(image, 0, 0, sourceWidth, sourceHeight);
  ctx.globalCompositeOperation = "destination-over";
  ctx.imageSmoothingQuality = "high";
  // Crop the edge pixels, which the blur makes see-through
  const inset = "filter" in smallCtx ? Math.min(6, sourceWidth / 4, sourceHeight / 4) : 0;
  ctx.drawImage(
    small,
    inset, inset, sourceWidth - inset * 2, sourceHeight - inset * 2,
    0, 0, width, height,
  );
}

function startBackgroundBlur(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  onReady: () => void,
  onError: () => void,
): () => void {
  let stopped = false;
  let ready = false;
  let raf = 0;
  const small = document.createElement("canvas");

  const fail = (error: unknown) => {
    if (stopped) return;
    stopped = true;
    console.error("Background blur stopped:", error);
    onError();
  };

  getSegmenter()
    .then(async (segmenter) => {
      await frameInProgress;
      if (stopped) return;
      segmenter.onResults((results) => {
        if (stopped) return;
        drawFrame(canvas, small, results);
        if (!ready) {
          ready = true;
          onReady();
        }
      });

      let lastTime = -1;
      const tick = async () => {
        if (stopped) return;
        if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== lastTime) {
          lastTime = video.currentTime;
          const sending = segmenter.send({ image: video });
          frameInProgress = sending.catch(() => undefined);
          try {
            await sending;
          } catch (error) {
            fail(error);
            return;
          }
        }
        if (!stopped) raf = requestAnimationFrame(tick);
      };
      tick();
    })
    .catch(fail);

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}

export type BlurStatus = "off" | "loading" | "on" | "error";

/** Draws the blurred version of `videoRef` on `canvasRef` while `enabled`. Show the canvas when the status is "on". */
export function useBackgroundBlur(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
): BlurStatus {
  const [status, setStatus] = useState<BlurStatus>("off");
  useEffect(() => {
    if (!enabled || !videoRef.current || !canvasRef.current) {
      setStatus("off");
      return;
    }
    setStatus("loading");
    return startBackgroundBlur(
      videoRef.current,
      canvasRef.current,
      () => setStatus("on"),
      () => setStatus("error"),
    );
  }, [enabled, videoRef, canvasRef]);
  return status;
}
