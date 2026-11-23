// Puzzle 5: show a random ArUco marker; the webcam must see that same marker.
// Browser port of p5_execute.py. Uses js-aruco2 (window.AR) with the
// ARUCO_MIP_36h12 dictionary (250 markers).

const DICTIONARY = "ARUCO_MIP_36h12";
const MAX_WIDTH = 640; // downscale camera frames for faster detection
// Default tolerance (12 bit errors) gives false detections inside the marker; 5 does not.
const MAX_HAMMING = 5;

// Light obfuscation only, so the password is not plain text in the source.
const K = [115, 117, 114, 112, 114, 105, 122, 101];
const P = [58, 56, 60, 63, 38, 40, 40, 42, 49, 58, 38];
const reveal = () => String.fromCharCode(...P.map((b, i) => b ^ K[i % K.length]));

const status = document.getElementById("p5-status");
const view = document.getElementById("camera-view");
const startButton = document.getElementById("start-camera");
const show = (msg, kind = "") => { status.textContent = msg; status.className = kind; };

// ----- Show the target marker -----
const dictionary = new AR.Dictionary(DICTIONARY);
const targetId = Math.floor(Math.random() * dictionary.codeList.length);
document.getElementById("marker").innerHTML = dictionary.generateSVG(targetId);

// ----- Camera + detection -----
const detector = new AR.Detector({ dictionaryName: DICTIONARY, maxHammingDistance: MAX_HAMMING });
const ctx = view.getContext("2d", { willReadFrequently: true });
let stream = null;
let lastWrongMessage = 0;

function stopCamera() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
}

function drawMarker(marker, color) {
  const c = marker.corners;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(c[0].x, c[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(c[i].x, c[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "16px sans-serif";
  ctx.fillText(String(marker.id), c[0].x, c[0].y - 4);
}

function loop(video) {
  if (!stream) return;
  if (video.readyState >= 2 && video.videoWidth > 0) {
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    ctx.drawImage(video, 0, 0, w, h);

    const markers = detector.detect(ctx.getImageData(0, 0, w, h));
    for (const m of markers) {
      const isTarget = m.id === targetId;
      drawMarker(m, isTarget ? "#11c45a" : "#e03030");
      if (isTarget) {
        stopCamera();
        show(`Successfully identified marker! The password for this puzzle is: ${reveal()}`, "success");
        return;
      }
    }
    if (markers.length > 0 && performance.now() - lastWrongMessage > 1000) {
      lastWrongMessage = performance.now();
      show("Found a marker but not the right one.", "error");
    }
  }
  requestAnimationFrame(() => loop(video));
}

startButton.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    show("Error: This browser has no camera access. The page must be opened over https.", "error");
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  } catch (err) {
    show(`Error: Please connect a working webcam to continue. (${err.name})`, "error");
    return;
  }
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  startButton.hidden = true;
  view.hidden = false;
  show("Looking for the marker...");
  loop(video);
});
