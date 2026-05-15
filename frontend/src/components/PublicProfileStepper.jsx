import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as faceapi from '@vladmandic/face-api';
import { Camera, Check, ImagePlus, X } from 'lucide-react';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelTextarea,
} from './PixelUIComponents';
import { upsertMyPublicProfile, verifySelfieForProfile } from '../api/client';
import { useAuthStore } from '../store/authStore';

const INTEREST_OPTIONS = [
  'Music', 'Movies', 'Gaming', 'Fitness', 'Travel', 'Books',
  'Anime', 'Art', 'Food',
];
const INTEREST_ICONS = {
  Music: '🎵', Movies: '🎬', Gaming: '🎮', Fitness: '💪',
  Travel: '✈️', Books: '📚', Anime: '⛩️', Art: '🎨', Food: '🍜',
};
const INTEREST_GENRE_OPTIONS = {
  Music: ['Pop', 'Rock', 'Hip Hop', 'Classical', 'Indie', 'Lo-fi', 'EDM', 'Jazz'],
  Movies: ['Action', 'Comedy', 'Romance', 'Thriller', 'Sci-Fi', 'Drama', 'Horror', 'Documentary'],
  Gaming: ['FPS', 'Battle Royale', 'RPG', 'Story Games', 'Sports', 'Racing', 'Strategy', 'Co-op'],
  Fitness: ['Gym', 'Yoga', 'Running', 'Home Workouts', 'Sports Training', 'Cycling', 'Pilates', 'Dance Fitness'],
  Travel: ['Road Trips', 'Mountains', 'Beaches', 'City Breaks', 'Luxury', 'Backpacking', 'Food Trips', 'Adventure'],
  Books: ['Fiction', 'Romance', 'Mystery', 'Fantasy', 'Self-help', 'Biography', 'Poetry', 'Non-fiction'],
  Anime: ['Shonen', 'Slice of Life', 'Romance', 'Fantasy', 'Psychological', 'Comedy', 'Sports', 'Action'],
  Art: ['Sketching', 'Digital Art', 'Painting', 'Photography', 'Crafts', 'Illustration', 'Street Art', 'Design'],
  Food: ['Street Food', 'Desserts', 'Healthy', 'Cafe Hopping', 'Spicy', 'Baking', 'Veg', 'Global Cuisine'],
};

const GENDER_OPTIONS = [
  { value: 'male', label: 'Man' },
  { value: 'female', label: 'Woman' },
  { value: 'other', label: 'Other' },
];
const INTERESTED_IN_OPTIONS = ['Men', 'Women', 'Everyone', 'Custom'];
const RELATIONSHIP_INTENT_OPTIONS = [
  'Serious relationship',
  'Casual dating',
  'New friends first',
  'Open to see where it goes',
];
const FACE_API_MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
const HEAD_TURN_THRESHOLD = 0.34;
const HEAD_CENTER_MIN = 0.4;
const HEAD_CENTER_MAX = 0.6;
const LIVENESS_CHALLENGES = [
  { id: 'center',     label: 'Center',     hint: 'Look straight at the camera' },
  { id: 'turn_left',  label: 'Turn Left',  hint: 'Slowly turn your head to the left' },
  { id: 'turn_right', label: 'Turn Right', hint: 'Now turn your head to the right' },
];
const STEPS = ['The Basics', 'Your Look', 'Your Vibe'];

function ChipButton({ active, children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={
        'font-pixel text-[8px] sm:text-[9px] uppercase px-2.5 sm:px-3 py-2 border-2 sm:border-4 border-ink transition-all duration-100 cursor-pointer ' +
        (active
          ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
          : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5 hover:shadow-neo') +
        ` ${className}`
      }
      {...props}
    >
      {children}
    </button>
  );
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageFromUrl(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image.'));
    image.src = src;
  });
}

async function fileToOptimizedDataUrl(file, { maxWidth = 1280, maxHeight = 1280, quality = 0.82 } = {}) {
  const originalSrc = await readFileAsDataUrl(file);
  const image = await loadImageFromUrl(originalSrc);
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare your photo.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src && !src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = src;
  });
}

function getNoseTurnRatio(landmarks) {
  const noseTip = landmarks.getNose()[3];
  const leftEyePts = landmarks.getLeftEye();
  const rightEyePts = landmarks.getRightEye();
  const leftX = leftEyePts.reduce((s, p) => s + p.x, 0) / leftEyePts.length;
  const rightX = rightEyePts.reduce((s, p) => s + p.x, 0) / rightEyePts.length;
  const minX = Math.min(leftX, rightX);
  const span = Math.abs(leftX - rightX);
  return span > 0 ? (noseTip.x - minX) / span : 0.5;
}

function splitListInput(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function calculateAgeFromDob(value) {
  if (!value) return '';
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return '';
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDelta = now.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

function deriveDobFromAge(ageValue) {
  const numericAge = Number(ageValue);
  if (!Number.isFinite(numericAge) || numericAge < 18) return '';
  const today = new Date();
  const derived = new Date(today.getFullYear() - numericAge, today.getMonth(), today.getDate());
  return derived.toISOString().slice(0, 10);
}

function sanitizeInterestGenresMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const next = {};
  for (const [interest, genres] of Object.entries(value)) {
    if (!INTEREST_OPTIONS.includes(interest) || !Array.isArray(genres)) continue;
    const allowedGenres = INTEREST_GENRE_OPTIONS[interest] ?? [];
    const uniqueGenres = [];
    for (const genre of genres) {
      if (typeof genre !== 'string') continue;
      if (!allowedGenres.includes(genre) || uniqueGenres.includes(genre)) continue;
      uniqueGenres.push(genre);
      if (uniqueGenres.length >= 5) break;
    }
    if (uniqueGenres.length) next[interest] = uniqueGenres;
  }
  return next;
}

const CONFIDENCE_CONFIG = {
  high:   { label: 'Strong Match', bars: 3, color: 'text-grass', barColor: 'bg-grass', border: 'border-grass', bg: 'bg-grass/10' },
  medium: { label: 'Weak Match',   bars: 1, color: 'text-sunny', barColor: 'bg-sunny', border: 'border-sunny', bg: 'bg-sunny/10' },
  none:   { label: 'No Match',     bars: 0, color: 'text-alert', barColor: 'bg-alert', border: 'border-alert', bg: 'bg-alert/10' },
};

function VerificationResultCard({ photo, matched, loading, result, status }) {
  if (loading || result === null) {
    return (
      <div className="mt-2 flex items-center gap-2 border-2 border-ink/30 px-2 py-1.5 bg-cloud animate-pulse">
        <div className="w-10 h-10 border-2 border-ink/30 bg-ink/10 shrink-0" />
        <p className="font-pixel text-[8px] uppercase text-ink/50">Verifying face match...</p>
      </div>
    );
  }

  const cfg = CONFIDENCE_CONFIG[result?.confidence ?? (matched ? 'medium' : 'none')];
  const displayDistance = !matched && result?.crossPhotoIssue && result?.primaryDistance != null
    ? result.primaryDistance
    : result?.distance;
  const distanceLabel = !matched && result?.crossPhotoIssue ? 'Main photo distance' : 'Distance';
  return (
    <div className={`mt-2 border-2 ${cfg.border} ${cfg.bg} px-2 py-2`}>
      <div className="flex items-center gap-2">
        <img src={photo} alt="Selfie" className={`w-10 h-10 border-2 ${cfg.border} object-cover shrink-0`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className={`font-pixel text-[8px] uppercase ${cfg.color}`}>{cfg.label}</p>
            <div className="flex gap-0.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className={`w-3 h-2 border border-ink/40 ${i < cfg.bars ? cfg.barColor : 'bg-ink/10'}`} />
              ))}
            </div>
          </div>
          {displayDistance != null && (
            <p className="font-sans text-[10px] text-ink/55 mt-0.5">
              {distanceLabel}: <span className={`font-semibold ${cfg.color}`}>{displayDistance}</span>
              <span className="text-ink/40"> / 0.52 threshold</span>
            </p>
          )}
          {!matched && status && (
            <p className="font-sans text-[10px] text-alert mt-0.5 leading-tight">{status}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PublicProfileStepper({ onComplete, onClose, initialProfile = null }) {
  const authUser = useAuthStore((state) => state.user);

  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(initialProfile?.display_name ?? '');
  const [ageInput, setAgeInput] = useState(
    initialProfile?.date_of_birth ? String(calculateAgeFromDob(initialProfile.date_of_birth)) : '',
  );
  const [gender, setGender] = useState(initialProfile?.gender ?? '');
  const [interestedIn, setInterestedIn] = useState(initialProfile?.interested_in ?? []);
  const [interestedInCustom, setInterestedInCustom] = useState('');
  const [cityRegion, setCityRegion] = useState(initialProfile?.city_region ?? '');
  const [photos, setPhotos] = useState(() => {
    const initialPhotos = [
      initialProfile?.avatar_url,
      ...(initialProfile?.additional_photo_urls ?? []),
    ].filter(Boolean);
    return initialPhotos.slice(0, 3);
  });
  const [bio, setBio] = useState(initialProfile?.bio ?? '');
  const [personality, setPersonality] = useState(initialProfile?.personality ?? '');
  const [relationshipIntent, setRelationshipIntent] = useState(initialProfile?.relationship_intent ?? '');
  const [interests, setInterests] = useState(initialProfile?.interests ?? []);
  const [interestGenres, setInterestGenres] = useState(() => sanitizeInterestGenresMap(initialProfile?.interest_genres));
  const [activeInterestGenreEditor, setActiveInterestGenreEditor] = useState(null);
  const [selfieVerified, setSelfieVerified] = useState(Boolean(initialProfile?.selfie_verified));
  const [verificationPhoto, setVerificationPhoto] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
  const [verificationPopup, setVerificationPopup] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraFaceAligned, setCameraFaceAligned] = useState(false);
  const [cameraGuideText, setCameraGuideText] = useState('Center your face inside the circle to capture.');
  const [cameraAutoCaptureCountdown, setCameraAutoCaptureCountdown] = useState(0);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [communityRulesAccepted, setCommunityRulesAccepted] = useState(Boolean(initialProfile?.community_rules_accepted));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [challengeIndex, setChallengeIndex] = useState(0);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const faceModelsPromiseRef = useRef(null);
  const alignmentStableCountRef = useRef(0);
  const autoCaptureLockRef = useRef(false);
  const challengeIndexRef = useRef(0);
  const challengeStableCountRef = useRef(0);
  const lastTurnDirectionRef = useRef(null);
  // Track last-rendered values so the detection loop only calls setState when something
  // actually changed — avoids cascading re-renders at 200ms intervals.
  const guideTextRef = useRef('');
  const faceAlignedRef = useRef(false);

  const age = useMemo(() => Number(ageInput) || '', [ageInput]);
  const photoSetSignature = useMemo(() => [...photos].sort().join('||'), [photos]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  function toggleItem(setter, value) {
    setter((prev) => {
      if (prev.includes(value)) return prev.filter((item) => item !== value);
      return [...prev, value];
    });
  }

  function toggleInterestedInOption(option) {
    setInterestedIn((prev) => {
      if (option === 'Everyone') return prev.includes('Everyone') ? [] : ['Everyone'];
      const withoutEveryone = prev.filter((item) => item !== 'Everyone');
      if (withoutEveryone.includes(option)) return withoutEveryone.filter((item) => item !== option);
      return [...withoutEveryone, option];
    });
  }

  function toggleInterestOption(interest) {
    setInterests((prev) => {
      const exists = prev.includes(interest);
      if (exists) {
        setInterestGenres((current) => {
          if (!(interest in current)) return current;
          const next = { ...current };
          delete next[interest];
          return next;
        });
        setActiveInterestGenreEditor((current) => (current === interest ? null : current));
        return prev.filter((item) => item !== interest);
      }
      if (prev.length >= 5) return prev;
      setActiveInterestGenreEditor(interest);
      return [...prev, interest];
    });
  }

  function toggleInterestGenre(interest, genre) {
    setInterestGenres((prev) => {
      const currentGenres = prev[interest] ?? [];
      const nextGenres = currentGenres.includes(genre)
        ? currentGenres.filter((item) => item !== genre)
        : [...currentGenres, genre].slice(0, 5);
      if (!nextGenres.length) {
        const next = { ...prev };
        delete next[interest];
        return next;
      }
      return { ...prev, [interest]: nextGenres };
    });
  }

  function getInterestedInValues() {
    if (!interestedIn.includes('Custom')) return interestedIn;
    return [...interestedIn.filter((item) => item !== 'Custom'), ...splitListInput(interestedInCustom)];
  }

  function validateStep(currentStep) {
    if (currentStep === 0) {
      if (!displayName.trim()) return 'Name is required.';
      if (!age || Number(age) < 18) return 'You must be 18 or older.';
      if (!gender) return 'Please select your gender.';
      if (getInterestedInValues().length === 0) return 'Choose who you are interested in.';
      if (!cityRegion.trim()) return 'City / region is required.';
    }
    if (currentStep === 1) {
      if (photos.length < 1) return 'Please upload at least 1 photo.';
      if (!bio.trim()) return 'Short bio is required.';
      if (verificationLoading) return 'Please wait while we verify your live selfie.';
      if (!verificationPhoto) return 'Please capture a live verification selfie.';
      if (!selfieVerified) return verificationStatus || 'Please verify that your live selfie matches your uploaded photo.';
    }
    if (currentStep === 2) {
      if (!personality) return 'Pick your personality vibe.';
      if (!relationshipIntent) return 'Choose your relationship intent.';
      if (interests.length < 3) return 'Select at least 3 interests.';
      if (!communityRulesAccepted) return 'You must agree to the community rules.';
    }
    return '';
  }

  function handleNext() {
    const nextError = validateStep(step);
    if (nextError) { setError(nextError); return; }
    setError('');
    setStep((current) => current + 1);
  }

  async function handleFinish() {
    const nextError = validateStep(step);
    if (nextError) { setError(nextError); return; }
    setLoading(true);
    setError('');
    try {
      const result = await upsertMyPublicProfile({
        display_name: displayName.trim(),
        bio: bio.trim(),
        gender,
        date_of_birth: deriveDobFromAge(ageInput),
        interested_in: getInterestedInValues(),
        city_region: cityRegion.trim(),
        interests,
        interest_genres: interestGenres,
        avatar_url: photos[0] || null,
        additional_photo_urls: photos.slice(1),
        age: Number(age),
        personality,
        relationship_intent: relationshipIntent,
        selfie_verified: selfieVerified,
        community_rules_accepted: communityRulesAccepted,
      });
      onComplete?.(result.profile ?? result);
    } catch (err) {
      const message = String(err?.message || '');
      setError(
        /entity too large|payload too large/i.test(message)
          ? 'Your photos are still too large. Please use clearer but smaller images and try again.'
          : err.message || 'Something went wrong. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePrimaryPhotoChange(event) {
    const files = Array.from(event.target.files ?? []).slice(0, 3 - photos.length);
    if (!files.length) return;
    try {
      const urls = await Promise.all(
        files.map((file) => fileToOptimizedDataUrl(file, { maxWidth: 1280, maxHeight: 1280, quality: 0.82 })),
      );
      setPhotos((prev) => [...prev, ...urls].slice(0, 3));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load those photos.');
    }
  }

  async function openCamera() {
    setCameraError('');
    setError('');
    setCameraFaceAligned(false);
    setCameraGuideText(LIVENESS_CHALLENGES[0].hint);
    setCameraAutoCaptureCountdown(0);
    alignmentStableCountRef.current = 0;
    autoCaptureLockRef.current = false;
    setChallengeIndex(0);
    challengeIndexRef.current = 0;
    challengeStableCountRef.current = 0;
    lastTurnDirectionRef.current = null;
    guideTextRef.current = LIVENESS_CHALLENGES[0].hint;
    faceAlignedRef.current = false;
    setVerificationResult(null);
    try {
      await ensureFaceApiModelsLoaded();
    } catch {
      setCameraError('Face detection models failed to load. Please check your internet connection and try again.');
      return;
    }
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      // Edge desktop can throw OverconstrainedError for facingMode:'user' — fall back to plain video:true
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      } catch (constraintErr) {
        const n = constraintErr?.name || '';
        if (n === 'OverconstrainedError' || n === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }
      streamRef.current = stream;
      // NOTE: do NOT assign srcObject here — the <video> element is inside {cameraOpen && ...}
      // and hasn't rendered yet. The useEffect below handles it after the re-render.
      setCameraOpen(true);
    } catch (err) {
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError('Camera access was blocked. Please allow camera permissions in your browser settings and try again.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError('No camera found. Please connect a camera and try again.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setCameraError('Camera is in use by another application. Please close other apps using the camera and try again.');
      } else {
        setCameraError('Could not start the camera. Please check permissions and try again.');
      }
    }
  }

  async function ensureFaceApiModelsLoaded() {
    if (!faceModelsPromiseRef.current) {
      faceModelsPromiseRef.current = Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(FACE_API_MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_API_MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_API_MODEL_URL),
      ]).catch((err) => {
        faceModelsPromiseRef.current = null;
        throw err;
      });
    }
    return faceModelsPromiseRef.current;
  }

  function closeCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    alignmentStableCountRef.current = 0;
    autoCaptureLockRef.current = false;
    challengeIndexRef.current = 0;
    challengeStableCountRef.current = 0;
    lastTurnDirectionRef.current = null;
    guideTextRef.current = LIVENESS_CHALLENGES[0].hint;
    faceAlignedRef.current = false;
    setChallengeIndex(0);
    setCameraFaceAligned(false);
    setCameraGuideText(LIVENESS_CHALLENGES[0].hint);
    setCameraAutoCaptureCountdown(0);
    setCameraOpen(false);
  }

  function captureVerificationPhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) { setCameraError('Camera is not ready yet.'); return; }
    if (!cameraFaceAligned && challengeIndexRef.current < LIVENESS_CHALLENGES.length) {
      setCameraError('Complete all the face checks to capture your selfie.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const maxSide = 960;
    const scale = Math.min(1, maxSide / canvas.width, maxSide / canvas.height);
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = Math.max(1, Math.round(canvas.width * scale));
    outputCanvas.height = Math.max(1, Math.round(canvas.height * scale));
    const outputContext = outputCanvas.getContext('2d');
    if (!outputContext) { setCameraError('Could not process your selfie.'); return; }
    outputContext.drawImage(canvas, 0, 0, outputCanvas.width, outputCanvas.height);
    const snapshot = outputCanvas.toDataURL('image/jpeg', 0.8);
    setVerificationPhoto(snapshot);
    setSelfieVerified(false);
    setVerificationStatus('');
    setVerificationResult(null);
    setVerificationLoading(true);
    setCameraError('');
    closeCamera();
  }

  function removePhoto(index) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  function movePhotoToFront(index) {
    setPhotos((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const selected = prev[index];
      const remaining = prev.filter((_, i) => i !== index);
      return [selected, ...remaining];
    });
  }

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    // Set muted programmatically before srcObject — Edge does not always honour the HTML
    // `muted` attribute, which can cause autoplay to be blocked by the browser's policy.
    video.muted = true;
    video.srcObject = streamRef.current;
    // Explicit play() is required on Edge; it doesn't reliably autoplay even with the attribute.
    video.play().catch(() => {});
  }, [cameraOpen]);

  useEffect(() => {
    if (!cameraOpen || !videoRef.current) return undefined;
    let cancelled = false;
    let timeoutId = null;
    // readyState retry guard: Edge can take longer for the camera stream to produce frames
    let readyStateRetries = 0;
    const MAX_READY_RETRIES = 60; // 60 × 150ms = 9 seconds max wait

    // Helpers that only call setState when the value actually changed, preventing
    // cascading re-renders at every 200ms detection tick.
    const setGuideText = (text) => {
      if (guideTextRef.current !== text) {
        guideTextRef.current = text;
        setCameraGuideText(text);
      }
    };
    const setAligned = (val) => {
      if (faceAlignedRef.current !== val) {
        faceAlignedRef.current = val;
        setCameraFaceAligned(val);
      }
    };

    const detectFaceAlignment = async () => {
      const video = videoRef.current;
      if (cancelled) return;

      // Edge: video may stay paused even after srcObject is set. Kick it back into play.
      if (video && video.paused && video.srcObject) {
        video.play().catch(() => {});
      }

      if (!video || video.readyState < 2) {
        readyStateRetries += 1;
        if (readyStateRetries > MAX_READY_RETRIES) {
          setGuideText('Camera is taking too long to start. Try refreshing.');
          return; // stop looping — camera never became ready
        }
        timeoutId = window.setTimeout(detectFaceAlignment, 150);
        return;
      }
      readyStateRetries = 0;

      try {
        const detectionOptions = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
        const detection = await faceapi.detectSingleFace(video, detectionOptions).withFaceLandmarks();
        if (cancelled) return;

        if (!detection?.detection?.box) {
          challengeStableCountRef.current = 0;
          setAligned(false);
          const ci = challengeIndexRef.current;
          setGuideText(ci < LIVENESS_CHALLENGES.length ? LIVENESS_CHALLENGES[ci].hint : 'Hold still...');
          return;
        }

        const { x, y, width, height } = detection.detection.box;
        const landmarks = detection.landmarks;
        const ci = challengeIndexRef.current;
        const videoWidth = video.videoWidth || 1;
        const videoHeight = video.videoHeight || 1;
        const faceCenterX = x + width / 2;
        const faceCenterY = y + height / 2;
        const ovalCenterX = videoWidth / 2;
        const ovalCenterY = videoHeight / 2;
        const ovalWidth = videoWidth * 0.68;
        const ovalHeight = videoHeight * 0.78;
        const ovalRadiusX = ovalWidth / 2;
        const ovalRadiusY = ovalHeight / 2;
        const normalizedDist =
          ((faceCenterX - ovalCenterX) ** 2) / ((ovalRadiusX * 0.42) ** 2) +
          ((faceCenterY - ovalCenterY) ** 2) / ((ovalRadiusY * 0.42) ** 2);
        const faceWidthCoverage = width / ovalWidth;
        const faceHeightCoverage = height / ovalHeight;
        const aligned =
          normalizedDist <= 1 &&
          faceWidthCoverage >= 0.44 && faceWidthCoverage <= 0.82 &&
          faceHeightCoverage >= 0.5 && faceHeightCoverage <= 0.84;

        const noseRatio = getNoseTurnRatio(landmarks);

        if (ci >= LIVENESS_CHALLENGES.length) {
          const headCentered = aligned && noseRatio >= HEAD_CENTER_MIN && noseRatio <= HEAD_CENTER_MAX;
          setAligned(headCentered);
          if (headCentered) {
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 3 && !autoCaptureLockRef.current) {
              autoCaptureLockRef.current = true;
              setGuideText('Capturing now...');
              captureVerificationPhoto();
            } else {
              setGuideText('Hold still...');
            }
          } else {
            challengeStableCountRef.current = 0;
            setGuideText('Look straight at the camera');
          }
          return;
        }

        setAligned(aligned);

        const challenge = LIVENESS_CHALLENGES[ci];
        if (challenge.id === 'center') {
          if (aligned) {
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 3) {
              challengeIndexRef.current = ci + 1;
              setChallengeIndex(ci + 1);
              challengeStableCountRef.current = 0;
            } else {
              setGuideText('Hold still...');
            }
          } else {
            challengeStableCountRef.current = 0;
            if (faceWidthCoverage < 0.44 || faceHeightCoverage < 0.5) setGuideText('Move closer to the camera');
            else if (faceWidthCoverage > 0.82 || faceHeightCoverage > 0.84) setGuideText('Move back slightly');
            else setGuideText(challenge.hint);
          }
        } else if (challenge.id === 'turn_left') {
          const isTurned = noseRatio < HEAD_TURN_THRESHOLD || noseRatio > (1 - HEAD_TURN_THRESHOLD);
          if (isTurned) {
            lastTurnDirectionRef.current = noseRatio < HEAD_TURN_THRESHOLD ? 'low' : 'high';
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 2) {
              challengeIndexRef.current = ci + 1;
              setChallengeIndex(ci + 1);
              challengeStableCountRef.current = 0;
            }
          } else {
            challengeStableCountRef.current = 0;
            setGuideText(challenge.hint);
          }
        } else if (challenge.id === 'turn_right') {
          const lastDir = lastTurnDirectionRef.current;
          const needLow = lastDir === 'high';
          const turnsOpposite =
            (needLow && noseRatio < HEAD_TURN_THRESHOLD) ||
            (!needLow && noseRatio > (1 - HEAD_TURN_THRESHOLD));
          const isTurned = noseRatio < HEAD_TURN_THRESHOLD || noseRatio > (1 - HEAD_TURN_THRESHOLD);
          if (turnsOpposite || (isTurned && lastDir === null)) {
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 2) {
              challengeIndexRef.current = LIVENESS_CHALLENGES.length;
              setChallengeIndex(LIVENESS_CHALLENGES.length);
              challengeStableCountRef.current = 0;
              setGuideText('Look straight at the camera');
            }
          } else {
            challengeStableCountRef.current = 0;
            setGuideText(challenge.hint);
          }
        }
      } catch {
        if (!cancelled) {
          challengeStableCountRef.current = 0;
          setAligned(false);
          setGuideText('Looking for your face...');
        }
      } finally {
        if (!cancelled) timeoutId = window.setTimeout(detectFaceAlignment, 200);
      }
    };

    detectFaceAlignment();
    return () => {
      cancelled = true;
      if (timeoutId) window.clearTimeout(timeoutId);
    };
  }, [cameraOpen]);

  useEffect(() => {
    setInterestGenres((prev) => {
      const next = {};
      for (const interest of interests) {
        if (prev[interest]?.length) next[interest] = prev[interest];
      }
      const prevKeys = Object.keys(prev).sort().join('||');
      const nextKeys = Object.keys(next).sort().join('||');
      return prevKeys === nextKeys ? prev : next;
    });
    setActiveInterestGenreEditor((current) => (current && interests.includes(current) ? current : null));
  }, [interests]);

  useEffect(() => {
    if (!photos.length) setSelfieVerified(Boolean(initialProfile?.selfie_verified));
  }, [photos.length, initialProfile?.selfie_verified]);

  useEffect(() => {
    let cancelled = false;

    async function runVerification() {
      if (!verificationPhoto) return;
      if (!photos[0]) {
        setSelfieVerified(false);
        setVerificationStatus('Upload your main profile photo first, then capture a live selfie.');
        return;
      }
      setVerificationLoading(true);
      setVerificationStatus('');
      setVerificationPopup(null);
      setVerificationResult(null);
      setCameraError('');
      try {
        await ensureFaceApiModelsLoaded();
        const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5 });
        const [selfieImg, ...refImgs] = await Promise.all([
          loadImageElement(verificationPhoto),
          ...photos.map(loadImageElement),
        ]);
        const [liveFace, ...refFaces] = await Promise.all([
          faceapi.detectSingleFace(selfieImg, options).withFaceLandmarks().withFaceDescriptor(),
          ...refImgs.map((img) => faceapi.detectSingleFace(img, options).withFaceLandmarks().withFaceDescriptor()),
        ]);
        if (!liveFace) throw new Error('No clear face detected in your selfie. Please retake it.');
        const validRefs = refFaces.filter(Boolean);
        if (!validRefs.length) throw new Error('No face detected in your profile photo.');

        const selfieDescriptor = Array.from(liveFace.descriptor);
        const refDescriptors = validRefs.map((f) => Array.from(f.descriptor));
        const result = await verifySelfieForProfile(selfieDescriptor, refDescriptors);

        if (cancelled) return;
        setSelfieVerified(result.matched);
        setVerificationResult(result);
        const confidenceLabel = { high: 'High confidence', medium: 'Medium confidence', none: '' }[result.confidence ?? 'none'];
        const failureDistance = result.crossPhotoIssue && result.primaryDistance != null
          ? `main photo distance: ${result.primaryDistance}`
          : `best match distance: ${result.distance ?? '?'}`;
        const nextStatus = result.matched
          ? `Verified. ${confidenceLabel} (distance: ${result.distance}).`
          : `Failed - ${failureDistance} (need <= 0.52). ${result.reason}. Use a well-lit, close-up selfie matching your uploaded photos.`;
        setVerificationStatus(nextStatus);
        setVerificationPopup({
          tone: result.matched ? 'success' : 'error',
          title: result.matched ? `Verified ✓ ${confidenceLabel}` : 'Verification Failed',
          message: nextStatus,
        });
      } catch (err) {
        if (cancelled) return;
        const nextMessage = err.message || 'Could not verify your selfie yet.';
        setSelfieVerified(false);
        setVerificationStatus(nextMessage);
        setVerificationPopup({ tone: 'error', title: 'Verification Failed', message: nextMessage });
      } finally {
        if (!cancelled) setVerificationLoading(false);
      }
    }

    runVerification();
    return () => { cancelled = true; };
  }, [photoSetSignature, verificationPhoto]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5"
      style={{ background: 'rgba(0,0,0,0.85)' }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        className="relative w-full max-w-2xl bg-cloud border-4 border-ink shadow-neo flex flex-col overflow-hidden"
        style={{ height: 'min(92vh, 840px)' }}
      >
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 bg-alert text-cloud border-2 border-ink flex items-center justify-center z-10 cursor-pointer hover:opacity-80"
          >
            <X size={14} strokeWidth={3} />
          </button>
        )}

        {/* Header */}
        <div className="bg-ink px-5 py-4 shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <div
                  key={i}
                  className={`border-2 flex items-center justify-center transition-all duration-300 ${
                    i < step
                      ? 'w-5 h-5 border-grass bg-grass'
                      : i === step
                        ? 'w-6 h-6 border-cloud bg-cloud'
                        : 'w-4 h-4 border-white/20 bg-transparent'
                  }`}
                >
                  {i < step && <Check size={9} strokeWidth={3} className="text-ink" />}
                  {i === step && <div className="w-2 h-2 bg-ink" />}
                </div>
              ))}
            </div>
            <span className="font-pixel text-[8px] text-white/40 uppercase tracking-widest">
              {step + 1} / {STEPS.length}
            </span>
          </div>
          <h2 className="font-pixel text-sm sm:text-base text-cloud leading-snug">{STEPS[step]}</h2>
          <div className="mt-2.5 h-1 bg-white/10 overflow-hidden">
            <motion.div
              className="h-full bg-cloud"
              animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
        </div>

        {/* Scrollable content */}
        {/* willChange:transform promotes this div to its own GPU compositing layer so the
            browser's compositor thread can process scroll events independently of the JS
            main thread — which is busy running faceapi ML inference every 200ms. */}
        <div className="px-4 sm:px-6 py-4 flex-1 min-h-0 overflow-y-auto" style={{ willChange: 'transform' }}>
          <AnimatePresence mode="wait">

            {/* Step 0 — The Basics */}
            {step === 0 && (
              <motion.div key="step0" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
                <div className="grid gap-4">
                  <p className="font-sans text-xs text-ink/50">Quick setup — only what matters for matching.</p>

                  {/* Name + Age */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <PixelLabel>Display Name *</PixelLabel>
                      <PixelInput
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        maxLength={40}
                        autoFocus
                      />
                    </div>
                    <div>
                      <PixelLabel>Age *</PixelLabel>
                      <PixelInput
                        type="number"
                        min={18}
                        max={99}
                        value={ageInput}
                        onChange={(e) => setAgeInput(e.target.value.replace(/[^\d]/g, '').slice(0, 2))}
                        placeholder="18"
                      />
                      <p className="font-sans text-[10px] text-ink/40 mt-1">{age ? `${age} years old` : '18+ only'}</p>
                    </div>
                  </div>

                  {/* Gender */}
                  <div>
                    <PixelLabel>Gender *</PixelLabel>
                    <div className="grid grid-cols-3 gap-2 mt-1">
                      {GENDER_OPTIONS.map(({ value, label }) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setGender(value)}
                          className={`border-4 border-ink py-3 font-pixel text-[9px] uppercase cursor-pointer transition-all
                            ${gender === value
                              ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                              : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interested In */}
                  <div>
                    <PixelLabel>Interested In *</PixelLabel>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {INTERESTED_IN_OPTIONS.map((option) => (
                        <ChipButton key={option} active={interestedIn.includes(option)} onClick={() => toggleInterestedInOption(option)}>
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                    {interestedIn.includes('Custom') && (
                      <div className="mt-2">
                        <PixelInput
                          value={interestedInCustom}
                          onChange={(e) => setInterestedInCustom(e.target.value)}
                          placeholder="e.g. Non-binary, Trans women..."
                        />
                      </div>
                    )}
                  </div>

                  {/* City */}
                  <div>
                    <PixelLabel>City / Region *</PixelLabel>
                    <PixelInput
                      value={cityRegion}
                      onChange={(e) => setCityRegion(e.target.value)}
                      placeholder="Mumbai, India"
                      maxLength={120}
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* Step 1 — Your Look */}
            {step === 1 && (
              <motion.div key="step1" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
                <div className="grid gap-4">

                  {/* Photos */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <PixelLabel>
                        Photos *{' '}
                        <span className="font-sans normal-case font-normal text-[10px] text-ink/40">
                          ({photos.length}/3 · 1 required)
                        </span>
                      </PixelLabel>
                      {photos.length < 3 && (
                        <label className="flex items-center gap-1.5 border-2 border-ink bg-cloud px-2.5 py-1 cursor-pointer hover:bg-ink hover:text-cloud transition-colors">
                          <ImagePlus size={11} />
                          <span className="font-pixel text-[7px] uppercase">Add photo</span>
                          <input type="file" accept="image/*" multiple className="hidden" onChange={handlePrimaryPhotoChange} />
                        </label>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {[0, 1, 2].map((slot) => {
                        const photo = photos[slot];
                        return photo ? (
                          <div key={`photo-${slot}-${photo.slice(0, 12)}`} className="relative aspect-[3/4] border-4 border-ink overflow-hidden group">
                            <img src={photo} alt={`Photo ${slot + 1}`} className="w-full h-full object-cover" />
                            {slot === 0 && (
                              <div className="absolute top-0 left-0 bg-ink px-2 py-0.5">
                                <span className="font-pixel text-[7px] text-cloud uppercase">Main</span>
                              </div>
                            )}
                            <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/50 transition-all duration-150 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
                              {slot !== 0 && (
                                <button type="button" onClick={() => movePhotoToFront(slot)}
                                  className="bg-cloud border-2 border-ink px-2 py-1 font-pixel text-[7px] uppercase text-ink cursor-pointer">
                                  Make Main
                                </button>
                              )}
                              <button type="button" onClick={() => removePhoto(slot)}
                                className="w-8 h-8 bg-alert border-2 border-ink flex items-center justify-center cursor-pointer">
                                <X size={13} strokeWidth={3} className="text-cloud" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            key={`empty-${slot}`}
                            className="relative aspect-[3/4] border-4 border-dashed border-ink/30 bg-ink/5 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-ink/60 hover:bg-ink/10 transition-all"
                          >
                            <span className="font-pixel text-3xl text-ink/15">{slot + 1}</span>
                            <ImagePlus size={20} className="text-ink/25" />
                            <span className="font-pixel text-[7px] uppercase text-ink/30">
                              {slot === 0 ? 'Main photo' : `Optional`}
                            </span>
                            <input type="file" accept="image/*" multiple className="hidden" onChange={handlePrimaryPhotoChange} />
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Face Check */}
                  <div className={`border-4 border-ink transition-colors ${selfieVerified ? 'bg-grass/8' : 'bg-ink/3'}`}>
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 border-2 border-ink flex items-center justify-center shrink-0 transition-colors ${selfieVerified ? 'bg-grass border-grass' : 'bg-cloud'}`}>
                          {selfieVerified ? <Check size={17} strokeWidth={3} className="text-cloud" /> : <Camera size={16} className="text-ink/60" />}
                        </div>
                        <div>
                          <p className="font-pixel text-[9px] uppercase text-ink">Live Face Check *</p>
                          <p className="font-sans text-[10px] text-ink/50 mt-0.5 leading-tight">
                            {selfieVerified
                              ? "You're verified — real person confirmed."
                              : verificationLoading
                                ? 'Analyzing your selfie against photo...'
                                : 'Pass 3 liveness checks to verify identity'}
                          </p>
                        </div>
                      </div>
                      {!selfieVerified && !cameraOpen && (
                        <PixelButton
                          variant="action"
                          className="px-3 py-1.5 text-[8px] shrink-0"
                          onClick={openCamera}
                          disabled={verificationLoading}
                        >
                          <Camera size={12} />
                          {verificationLoading ? 'Analyzing...' : verificationPhoto ? 'Retake' : 'Start Check'}
                        </PixelButton>
                      )}
                      {selfieVerified && (
                        <div className="border-2 border-grass bg-grass/15 px-2.5 py-1 font-pixel text-[8px] uppercase text-grass flex items-center gap-1.5">
                          <Check size={10} strokeWidth={3} /> Verified
                        </div>
                      )}
                    </div>

                    {/* Analyzing */}
                    {verificationLoading && verificationPhoto && (
                      <div className="mx-3.5 mb-3 border-t-2 border-ink/15 pt-3 flex items-center gap-3">
                        <div className="relative shrink-0">
                          <img src={verificationPhoto} alt="Selfie" className="w-14 h-14 border-2 border-ink object-cover" />
                          <div className="absolute inset-0 border-2 border-grass animate-pulse opacity-60" />
                        </div>
                        <div>
                          <p className="font-pixel text-[8px] uppercase text-ink">Comparing faces...</p>
                          <div className="flex gap-1 mt-2">
                            {[0, 1, 2].map((i) => (
                              <div key={i} className="w-2 h-2 bg-ink animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Camera UI */}
                    {cameraOpen && (
                      <div className="mx-3.5 mb-3 border-t-2 border-ink/15 pt-3 grid gap-3">
                        <div className="flex justify-center gap-6">
                          {LIVENESS_CHALLENGES.map((ch, i) => (
                            <div key={ch.id} className="flex flex-col items-center gap-1">
                              <div className={`w-8 h-8 border-2 border-ink flex items-center justify-center font-pixel text-[9px] transition-all duration-200 ${
                                challengeIndex > i ? 'bg-grass border-grass text-cloud' : challengeIndex === i ? 'bg-sunny text-ink animate-pulse' : 'bg-cloud text-ink/30'
                              }`}>
                                {challengeIndex > i ? <Check size={12} strokeWidth={3} /> : i + 1}
                              </div>
                              <span className={`font-pixel text-[6px] uppercase text-center leading-tight ${challengeIndex === i ? 'text-ink' : challengeIndex > i ? 'text-grass' : 'text-ink/30'}`}>
                                {ch.label}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="relative border-4 border-ink overflow-hidden bg-ink aspect-video">
                          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                            <div
                              className={`rounded-[50%] border-[3px] transition-colors duration-150 ${
                                challengeIndex >= LIVENESS_CHALLENGES.length
                                  ? 'border-grass shadow-[0_0_0_9999px_rgba(15,23,42,0.45),0_0_14px_rgba(74,222,128,0.5)]'
                                  : cameraFaceAligned
                                    ? 'border-grass shadow-[0_0_0_9999px_rgba(15,23,42,0.52)]'
                                    : 'border-white/50 shadow-[0_0_0_9999px_rgba(15,23,42,0.52)]'
                              }`}
                              style={{ width: '68%', height: '78%' }}
                            />
                          </div>
                          {challengeIndex === 1 && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-start pl-4">
                              <span className="text-white/80 text-4xl leading-none animate-pulse">←</span>
                            </div>
                          )}
                          {challengeIndex === 2 && (
                            <div className="pointer-events-none absolute inset-0 flex items-center justify-end pr-4">
                              <span className="text-white/80 text-4xl leading-none animate-pulse">→</span>
                            </div>
                          )}
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 pb-2 flex justify-center">
                            <div className={`border-2 border-ink/60 px-3 py-1 font-pixel text-[8px] uppercase tracking-wide transition-colors duration-200 ${
                              challengeIndex >= LIVENESS_CHALLENGES.length ? 'bg-grass/90 text-cloud border-grass' : cameraFaceAligned && challengeIndex < LIVENESS_CHALLENGES.length ? 'bg-sunny/90 text-ink' : 'bg-ink/80 text-cloud'
                            }`}>
                              {cameraGuideText}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p className="font-sans text-[10px] text-ink/50">
                            {challengeIndex < LIVENESS_CHALLENGES.length
                              ? `${challengeIndex + 1}/${LIVENESS_CHALLENGES.length}: ${LIVENESS_CHALLENGES[challengeIndex].hint}`
                              : 'All checks passed - look straight once more.'}
                          </p>
                          <PixelButton variant="secondary" className="px-2.5 py-1 text-[8px] shrink-0" onClick={closeCamera}>
                            Cancel
                          </PixelButton>
                        </div>
                      </div>
                    )}

                    {/* Result card */}
                    {!cameraOpen && !verificationLoading && verificationPhoto && (
                      <div className="mx-3.5 mb-3 border-t-2 border-ink/15 pt-3">
                        <VerificationResultCard
                          photo={verificationPhoto}
                          matched={selfieVerified}
                          loading={false}
                          result={verificationResult}
                          status={verificationStatus}
                        />
                      </div>
                    )}

                    {cameraError && (
                      <p className="px-3.5 pb-3 font-sans text-[11px] text-alert">{cameraError}</p>
                    )}
                  </div>

                  {/* Bio */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <PixelLabel>Short Bio *</PixelLabel>
                      <span className="font-sans text-[10px] text-ink/35">{bio.length}/120</span>
                    </div>
                    <PixelTextarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value.slice(0, 120))}
                      placeholder='"Coffee addict who loves deep talks."'
                      maxLength={120}
                      rows={3}
                      className="text-xs sm:text-sm"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[
                        'Engineer by day, musician by night.',
                        'Making the world better one laugh at a time.',
                      ].map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          onClick={() => setBio(ex)}
                          className="font-sans text-[10px] text-ink/40 hover:text-ink/70 border border-ink/15 hover:border-ink/30 px-2 py-0.5 cursor-pointer transition-colors"
                        >
                          "{ex}"
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Step 2 — Your Vibe */}
            {step === 2 && (
              <motion.div key="step2" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
                <div className="grid gap-5">

                  {/* Personality */}
                  <div>
                    <PixelLabel>Personality *</PixelLabel>
                    <div className="grid grid-cols-3 gap-2 mt-1">
                      {[
                        { value: 'Introvert', emoji: '🎧', desc: 'Recharge solo' },
                        { value: 'Ambivert',  emoji: '⚖️',  desc: 'Both worlds' },
                        { value: 'Extrovert', emoji: '🎉', desc: 'Energy giver' },
                      ].map(({ value, emoji, desc }) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setPersonality(value)}
                          className={`border-4 border-ink p-3 flex flex-col items-center gap-1 cursor-pointer transition-all
                            ${personality === value
                              ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                              : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5'}`}
                        >
                          <span className="text-2xl leading-none">{emoji}</span>
                          <p className="font-pixel text-[8px] uppercase mt-0.5">{value}</p>
                          <p className={`font-sans text-[10px] ${personality === value ? 'text-cloud/60' : 'text-ink/45'}`}>{desc}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Relationship Intent */}
                  <div>
                    <PixelLabel>Relationship Intent *</PixelLabel>
                    <div className="grid gap-1.5 mt-1">
                      {RELATIONSHIP_INTENT_OPTIONS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setRelationshipIntent(option)}
                          className={`flex items-center justify-between border-4 border-ink px-3.5 py-2.5 text-left cursor-pointer transition-all
                            ${relationshipIntent === option
                              ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                              : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5'}`}
                        >
                          <span className="font-pixel text-[9px] uppercase">{option}</span>
                          {relationshipIntent === option && <Check size={14} strokeWidth={3} className="text-cloud shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interests */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <PixelLabel>Interests *</PixelLabel>
                      <span className={`font-pixel text-[9px] uppercase border-2 border-ink px-2 py-0.5 transition-colors ${interests.length >= 3 ? 'bg-ink text-cloud' : 'bg-cloud text-ink'}`}>
                        {interests.length}/5
                      </span>
                    </div>
                    <p className="font-sans text-xs text-ink/50 mb-2">Pick at least 3 — genres are optional.</p>

                    <div className="grid grid-cols-3 gap-2">
                      {INTEREST_OPTIONS.map((label) => {
                        const icon = INTEREST_ICONS[label] ?? '•';
                        const active = interests.includes(label);
                        const hasGenres = (interestGenres[label] ?? []).length > 0;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => toggleInterestOption(label)}
                            className={`relative border-4 border-ink p-2.5 flex flex-col items-center gap-1 cursor-pointer transition-all
                              ${active
                                ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                                : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5'}
                              ${!active && interests.length >= 5 ? 'opacity-40 cursor-not-allowed hover:translate-y-0 hover:shadow-neo-sm' : ''}`}
                          >
                            <span className="text-xl leading-none">{icon}</span>
                            <span className="font-pixel text-[8px] uppercase">{label}</span>
                            {active && hasGenres && (
                              <div className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-grass border-2 border-cloud flex items-center justify-center">
                                <Check size={8} strokeWidth={3} className="text-cloud" />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Genre editor */}
                    {activeInterestGenreEditor && (
                      <div className="mt-3 border-4 border-ink bg-sunny/15 p-3">
                        <div className="flex items-center justify-between mb-2.5">
                          <div>
                            <p className="font-pixel text-[9px] uppercase text-ink">
                              {INTEREST_ICONS[activeInterestGenreEditor]} {activeInterestGenreEditor} — Pick genres
                            </p>
                            <p className="font-sans text-[10px] text-ink/50 mt-0.5">
                              {(interestGenres[activeInterestGenreEditor] ?? []).length}/5 selected · optional
                            </p>
                          </div>
                          <PixelButton variant="secondary" className="px-2.5 py-1 text-[8px]" onClick={() => setActiveInterestGenreEditor(null)}>
                            Done
                          </PixelButton>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(INTEREST_GENRE_OPTIONS[activeInterestGenreEditor] ?? []).map((genre) => (
                            <ChipButton
                              key={`${activeInterestGenreEditor}-${genre}`}
                              active={(interestGenres[activeInterestGenreEditor] ?? []).includes(genre)}
                              onClick={() => toggleInterestGenre(activeInterestGenreEditor, genre)}
                            >
                              {genre}
                            </ChipButton>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Genre summary */}
                    {interests.length > 0 && Object.values(interestGenres).some((g) => g.length > 0) && (
                      <div className="mt-2 grid gap-1.5">
                        {interests
                          .filter((i) => (interestGenres[i] ?? []).length > 0)
                          .map((interest) => (
                            <button
                              key={`sum-${interest}`}
                              type="button"
                              onClick={() => setActiveInterestGenreEditor(interest)}
                              className="flex items-center gap-3 border-2 border-ink/30 bg-cloud px-3 py-1.5 text-left hover:border-ink cursor-pointer transition-colors"
                            >
                              <span className="font-pixel text-[8px] text-ink/50 uppercase w-14 shrink-0">{interest}</span>
                              <span className="font-sans text-[11px] text-ink/65 truncate flex-1">{interestGenres[interest].join(', ')}</span>
                              <span className="font-pixel text-[7px] text-ink/30 shrink-0">edit</span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Community Rules */}
                  <div>
                    <PixelLabel>Community Rules *</PixelLabel>
                    <button
                      type="button"
                      onClick={() => setCommunityRulesAccepted((v) => !v)}
                      className={`mt-1 w-full flex items-center gap-3.5 border-4 border-ink px-4 py-3 text-left cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-neo-sm ${communityRulesAccepted ? 'bg-grass/10' : 'bg-cloud'}`}
                    >
                      <span className="text-2xl shrink-0 leading-none">📜</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-pixel text-[9px] uppercase text-ink">I agree to the Community Rules</p>
                          {!communityRulesAccepted && (
                            <span className="font-pixel text-[7px] text-alert uppercase border border-alert px-1">Required</span>
                          )}
                        </div>
                        <p className="font-sans text-[11px] text-ink/50 mt-0.5 leading-tight">
                          Respect everyone. No harassment, hate speech, or explicit content.
                        </p>
                      </div>
                      <div className={`w-8 h-8 border-4 border-ink flex items-center justify-center shrink-0 transition-colors ${communityRulesAccepted ? 'bg-ink' : 'bg-cloud'}`}>
                        {communityRulesAccepted && <Check size={14} strokeWidth={3} className="text-cloud" />}
                      </div>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

          </AnimatePresence>

          {error && (
            <div className="mt-4 bg-alert/10 border-4 border-alert text-alert px-3 py-2.5 font-sans text-[11px] sm:text-sm leading-snug">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t-4 border-ink px-4 sm:px-6 py-3 flex justify-between items-center gap-3 bg-cloud shrink-0">
          {step > 0 ? (
            <PixelButton
              variant="secondary"
              className="min-w-[100px]"
              onClick={() => { setError(''); setStep((current) => current - 1); }}
            >
              ← Back
            </PixelButton>
          ) : (
            <div className="min-w-[100px]" />
          )}

          {step < STEPS.length - 1 ? (
            <PixelButton
              variant="primary"
              className="min-w-[100px]"
              onClick={handleNext}
              disabled={step === 1 && (verificationLoading || !verificationPhoto || !selfieVerified)}
            >
              Next →
            </PixelButton>
          ) : (
            <PixelButton variant="action" className="min-w-[100px]" onClick={handleFinish} disabled={loading}>
              {loading ? 'Saving...' : 'Enter Room →'}
            </PixelButton>
          )}
        </div>

        {/* Verification result popup */}
        <AnimatePresence>
          {verificationPopup && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-ink/65 p-4"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className="w-full max-w-sm border-4 border-ink bg-cloud p-5 shadow-neo"
              >
                <p className={`font-pixel text-xs uppercase ${verificationPopup.tone === 'success' ? 'text-grass' : 'text-alert'}`}>
                  {verificationPopup.title}
                </p>
                <p className="mt-2.5 font-sans text-sm text-ink/80 leading-relaxed">
                  {verificationPopup.message}
                </p>
                <div className="mt-4 flex justify-end">
                  <PixelButton
                    variant={verificationPopup.tone === 'success' ? 'primary' : 'action'}
                    className="px-4 py-2 text-[9px]"
                    onClick={() => setVerificationPopup(null)}
                  >
                    {verificationPopup.tone === 'success' ? 'Continue' : 'Try Again'}
                  </PixelButton>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
