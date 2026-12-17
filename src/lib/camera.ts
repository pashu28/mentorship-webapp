/**
 * Camera helpers shared by the meeting lobby and the video room.
 *
 * The mentee picks a front ("user") or rear ("environment") camera in the
 * lobby, and can mirror it or blur the background. The choices are saved so
 * the video room opens the same camera with the same look.
 */

type VideoConstraints = Exclude<
  NonNullable<Parameters<typeof navigator.mediaDevices.getUserMedia>[0]>["video"],
  boolean | undefined
>;

export type CameraFacing = "user" | "environment";

export interface CameraPrefs {
  facing: CameraFacing;
  /** Device actually opened last time, so the video room reuses it. */
  deviceId?: string;
  mirrored: boolean;
  /** Blur everything behind the person. */
  blurred: boolean;
  /** Ask the camera for 720p instead of 360p. */
  hd: boolean;
  micOn: boolean;
  camOn: boolean;
}

const STORAGE_KEY = "mentorAI_cameraPrefs";

export const DEFAULT_CAMERA_PREFS: CameraPrefs = {
  facing: "user",
  mirrored: true,
  blurred: false,
  hd: true,
  micOn: true,
  camOn: true,
};

export function loadCameraPrefs(): CameraPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_CAMERA_PREFS, ...(JSON.parse(raw) as Partial<CameraPrefs>) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_CAMERA_PREFS };
}

export function saveCameraPrefs(prefs: CameraPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

const REAR_LABEL = /back|rear|environment|world/i;
const FRONT_LABEL = /front|user|face|facetime|integrated|built-in/i;

async function listCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === "videoinput");
}

/** Which way the opened track actually faces, when the browser reports it. */
function trackFacing(stream: MediaStream): CameraFacing | undefined {
  const track = stream.getVideoTracks()[0];
  const facing = track?.getSettings?.().facingMode;
  if (facing === "user" || facing === "environment") return facing;
  const label = track?.label ?? "";
  if (REAR_LABEL.test(label)) return "environment";
  if (FRONT_LABEL.test(label)) return "user";
  return undefined;
}

export interface OpenedCamera {
  stream: MediaStream;
  deviceId?: string;
  label: string;
  /** False when the requested side could not be found and another camera was used. */
  matched: boolean;
  cameraCount: number;
  /** Size the camera really delivers, which can differ from what was asked. */
  width?: number;
  height?: number;
}

/**
 * Open the camera facing the requested way.
 *
 * Phones and tablets honour `facingMode`. Laptops usually do not, so when the
 * opened camera is not the one asked for, fall back to the device list: a
 * camera whose label says back/rear, or else any camera other than the one
 * just opened (an external webcam, for example).
 */
export async function openCamera(
  facing: CameraFacing,
  opts: { hd?: boolean; deviceId?: string } = {},
): Promise<OpenedCamera> {
  const size = opts.hd === false
    ? { width: { ideal: 640 }, height: { ideal: 360 } }
    : { width: { ideal: 1280 }, height: { ideal: 720 } };

  const open = (video: VideoConstraints) =>
    navigator.mediaDevices.getUserMedia({ video: { ...size, ...video }, audio: false });

  const finish = async (stream: MediaStream, matched: boolean): Promise<OpenedCamera> => {
    const track = stream.getVideoTracks()[0];
    const cameras = await listCameras().catch(() => []);
    return {
      stream,
      deviceId: track?.getSettings?.().deviceId,
      label: track?.label ?? "",
      matched,
      cameraCount: cameras.length,
      width: track?.getSettings?.().width,
      height: track?.getSettings?.().height,
    };
  };

  // 1. A device remembered from the lobby.
  if (opts.deviceId) {
    try {
      return await finish(await open({ deviceId: { exact: opts.deviceId } }), true);
    } catch {
      /* device gone: fall through */
    }
  }

  // 2. Ask for the side directly; `exact` so a phone does not quietly hand back the other one.
  let stream: MediaStream | null = null;
  try {
    stream = await open({ facingMode: { exact: facing } });
  } catch {
    stream = null;
  }
  if (stream) return finish(stream, true);

  // 3. Any camera, then check whether it is the right side.
  stream = await open({ facingMode: { ideal: facing } });
  const got = trackFacing(stream);
  if (got === facing) return finish(stream, true);

  // 4. Labels are only filled in once permission is granted, which it now is.
  const cameras = await listCameras().catch(() => []);
  const currentId = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
  const wanted = facing === "environment" ? REAR_LABEL : FRONT_LABEL;
  const candidate =
    cameras.find((c) => c.deviceId !== currentId && wanted.test(c.label)) ??
    (got === undefined && facing === "user" ? undefined : cameras.find((c) => c.deviceId !== currentId));

  if (candidate) {
    stream.getTracks().forEach((t) => t.stop());
    try {
      return await finish(await open({ deviceId: { exact: candidate.deviceId } }), true);
    } catch {
      stream = await open({});
    }
  }

  // Only one camera, or the right one would not open: use what we have.
  return finish(stream, got === undefined && facing === "user");
}

export function stopStream(stream: MediaStream | null | undefined): void {
  stream?.getTracks().forEach((t) => t.stop());
}
