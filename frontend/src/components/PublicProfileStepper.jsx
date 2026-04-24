import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as faceapi from 'face-api.js';
import { Camera, Check, ImagePlus, X } from 'lucide-react';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelTextarea,
} from './PixelUIComponents';
import { upsertMyPublicProfile } from '../api/client';
import { useAuthStore } from '../store/authStore';

const INTEREST_OPTIONS = [
  'Music', 'Movies', 'Gaming', 'Fitness', 'Travel', 'Books',
  'Anime', 'Art', 'Food',
];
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
const LANGUAGE_OPTIONS = [
  'English', 'Hindi', 'Bengali', 'Telugu', 'Marathi', 'Tamil', 'Urdu', 'Gujarati',
  'Kannada', 'Malayalam', 'Punjabi', 'Odia', 'Assamese', 'Spanish', 'French',
  'German', 'Japanese', 'Korean', 'Chinese', 'Arabic', 'Russian', 'Portuguese',
];

const INTERESTED_IN_OPTIONS = ['Men', 'Women', 'Everyone', 'Custom'];
const PERSONALITY_OPTIONS = ['Introvert', 'Ambivert', 'Extrovert'];
const CONVERSATION_STYLE_OPTIONS = ['Funny', 'Deep talks', 'Chill', 'Energetic', 'Flirty', 'Intellectual'];
const HUMOR_TYPE_OPTIONS = ['Dark', 'Wholesome', 'Sarcastic'];
const ENERGY_MATCH_PREFERENCE_OPTIONS = ['Match my vibe', 'Opposites welcome'];
const RELATIONSHIP_INTENT_OPTIONS = ['Serious relationship', 'Casual dating', 'New friends first', 'Open to see where it goes'];
const SMOKING_OPTIONS = ['No', 'Occasionally', 'Yes'];
const DRINKING_OPTIONS = ['No', 'Socially', 'Yes'];
const FITNESS_OPTIONS = ['Low key', 'Active', 'Gym regular', 'Athletic'];
const SLEEP_OPTIONS = ['Early bird', 'Night owl'];
const WORK_STUDY_STATUS_OPTIONS = ['Student', 'Working', 'Both'];
const EVENT_TIME_OPTIONS = ['Morning', 'Evening', 'Late Night'];
const SESSION_TYPE_OPTIONS = ['Voice only', 'Video', 'Text first then voice'];
const FACE_API_MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights';
const FACE_MATCH_THRESHOLD = 0.42;
const FACE_SOFT_MATCH_THRESHOLD = 0.5;
const FACE_AVERAGE_MATCH_THRESHOLD = 0.46;
const STEPS = [
  'Basic Identity',
  'Profile Media',
  'Personality & Vibe',
  'Interests',
  'Lifestyle',
  'Event Preferences',
  'Safety & Verification',
];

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

function ToggleRow({ label, value, onChange, hint, disabled = false }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange?.(!value)}
      className={`w-full flex items-center justify-between gap-3 border-4 border-ink px-3 py-2 text-left ${
        disabled ? 'bg-ink/10 opacity-70 cursor-not-allowed' : value ? 'bg-grass/20' : 'bg-cloud'
      }`}
      disabled={disabled}
    >
      <div>
        <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">{label}</p>
        {hint ? <p className="font-sans text-[11px] text-ink/50 mt-1">{hint}</p> : null}
      </div>
      <div className={`w-7 h-7 border-4 border-ink flex items-center justify-center ${value ? 'bg-ink text-cloud' : 'bg-cloud text-transparent'}`}>
        <Check size={14} strokeWidth={3} />
      </div>
    </button>
  );
}

function MediaTile({ src, onRemove }) {
  return (
    <div className="relative w-16 h-16 sm:w-20 sm:h-20 border-4 border-ink bg-ink/10 overflow-hidden">
      <img src={src} alt="Profile preview" className="w-full h-full object-cover" />
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          className="absolute top-0 right-0 w-4 h-4 bg-alert text-cloud border-l-2 border-b-2 border-ink flex items-center justify-center"
        >
          <X size={7} strokeWidth={2} />
        </button>
      ) : null}
    </div>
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

  if (!context) {
    throw new Error('Could not prepare your photo.');
  }

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image for verification.'));
    image.src = src;
  });
}

function splitListInput(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeLanguageList(value) {
  return cleanUniqueStringArray(value, 6, 40);
}

function cleanUniqueStringArray(value, limit = 10, itemMax = 80) {
  if (!Array.isArray(value)) return [];
  const unique = [];

  for (const item of value) {
    const cleaned = String(item || '').trim().slice(0, itemMax);
    if (!cleaned) continue;
    const alreadyIncluded = unique.some(
      (existing) => existing.toLowerCase() === cleaned.toLowerCase(),
    );
    if (alreadyIncluded) continue;
    unique.push(cleaned);
    if (unique.length >= limit) break;
  }

  return unique;
}

function calculateAgeFromDob(value) {
  if (!value) return '';
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return '';

  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDelta = now.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

function deriveDobFromAge(ageValue) {
  const numericAge = Number(ageValue);
  if (!Number.isFinite(numericAge) || numericAge < 18) return '';

  const today = new Date();
  const derived = new Date(today.getFullYear() - numericAge, today.getMonth(), today.getDate());
  return derived.toISOString().slice(0, 10);
}

function StepFrame({ children }) {
  return <div className="grid gap-2.5 content-start">{children}</div>;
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

    if (uniqueGenres.length) {
      next[interest] = uniqueGenres;
    }
  }

  return next;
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
  const [selectedLanguages, setSelectedLanguages] = useState(() => sanitizeLanguageList(initialProfile?.languages ?? []));
  const [languageQuery, setLanguageQuery] = useState('');
  const [photos, setPhotos] = useState(() => {
    const initialPhotos = [
      initialProfile?.avatar_url,
      ...(initialProfile?.additional_photo_urls ?? []),
    ].filter(Boolean);
    return initialPhotos.slice(0, 3);
  });
  const [bio, setBio] = useState(initialProfile?.bio ?? '');
  const [personality, setPersonality] = useState(initialProfile?.personality ?? '');
  const [conversationStyles, setConversationStyles] = useState(initialProfile?.conversation_styles ?? []);
  const [humorType, setHumorType] = useState(initialProfile?.humor_type ?? '');
  const [energyMatchPreference, setEnergyMatchPreference] = useState(initialProfile?.energy_match_preference ?? '');
  const [relationshipIntent, setRelationshipIntent] = useState(initialProfile?.relationship_intent ?? '');
  const [interests, setInterests] = useState(initialProfile?.interests ?? []);
  const [interestGenres, setInterestGenres] = useState(() => sanitizeInterestGenresMap(initialProfile?.interest_genres));
  const [activeInterestGenreEditor, setActiveInterestGenreEditor] = useState(null);
  const [smoking, setSmoking] = useState(initialProfile?.smoking ?? '');
  const [drinking, setDrinking] = useState(initialProfile?.drinking ?? '');
  const [fitnessLevel, setFitnessLevel] = useState(initialProfile?.fitness_level ?? '');
  const [sleepSchedule, setSleepSchedule] = useState(initialProfile?.sleep_schedule ?? '');
  const [workStudyStatus, setWorkStudyStatus] = useState(initialProfile?.work_study_status ?? '');
  const [preferredEventTimes, setPreferredEventTimes] = useState(initialProfile?.preferred_event_times ?? []);
  const [preferredSessionTypes, setPreferredSessionTypes] = useState(initialProfile?.preferred_session_types ?? []);
  const [comfortableAgeMin, setComfortableAgeMin] = useState(initialProfile?.comfortable_age_min ?? 21);
  const [comfortableAgeMax, setComfortableAgeMax] = useState(initialProfile?.comfortable_age_max ?? 35);
  const [phoneVerified, setPhoneVerified] = useState(Boolean(initialProfile?.phone_verified));
  const [selfieVerified, setSelfieVerified] = useState(Boolean(initialProfile?.selfie_verified));
  const [verificationPhoto, setVerificationPhoto] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
  const [verificationPopup, setVerificationPopup] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraFaceAligned, setCameraFaceAligned] = useState(false);
  const [cameraGuideText, setCameraGuideText] = useState('Center your face inside the circle to capture.');
  const [cameraAutoCaptureCountdown, setCameraAutoCaptureCountdown] = useState(0);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [communityRulesAccepted, setCommunityRulesAccepted] = useState(Boolean(initialProfile?.community_rules_accepted));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const faceModelsPromiseRef = useRef(null);
  const alignmentStableCountRef = useRef(0);
  const autoCaptureLockRef = useRef(false);

  const age = useMemo(() => Number(ageInput) || '', [ageInput]);
  const emailVerified = Boolean(authUser?.isVerified);
  const languageSuggestions = useMemo(() => {
    const query = languageQuery.trim().toLowerCase();
    if (!query) return [];

    return LANGUAGE_OPTIONS.filter((language) => {
      const alreadySelected = selectedLanguages.some(
        (selected) => selected.toLowerCase() === language.toLowerCase(),
      );
      return !alreadySelected && language.toLowerCase().includes(query);
    }).slice(0, 6);
  }, [languageQuery, selectedLanguages]);
  const photoSetSignature = useMemo(
    () => [...photos].sort().join('||'),
    [photos],
  );
  const stepNeedsScroll =
    step !== 1 || (step === 1 && (cameraOpen || photos.length > 0));

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  function toggleItem(setter, value, limit = null) {
    setter((prev) => {
      if (prev.includes(value)) return prev.filter((item) => item !== value);
      if (limit && prev.length >= limit) return prev;
      return [...prev, value];
    });
  }

  function toggleInterestedInOption(option) {
    setInterestedIn((prev) => {
      if (option === 'Everyone') {
        return prev.includes('Everyone') ? [] : ['Everyone'];
      }

      const withoutEveryone = prev.filter((item) => item !== 'Everyone');
      if (withoutEveryone.includes(option)) {
        return withoutEveryone.filter((item) => item !== option);
      }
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

      return {
        ...prev,
        [interest]: nextGenres,
      };
    });
  }

  function getInterestedInValues() {
    if (!interestedIn.includes('Custom')) return interestedIn;
    return [...interestedIn.filter((item) => item !== 'Custom'), ...splitListInput(interestedInCustom)];
  }

  function addLanguage(language) {
    setSelectedLanguages((prev) => sanitizeLanguageList([...prev, language]));
    setLanguageQuery('');
  }

  function removeLanguage(language) {
    setSelectedLanguages((prev) =>
      prev.filter((item) => item.toLowerCase() !== language.toLowerCase()),
    );
  }

  function validateStep(currentStep) {
    if (currentStep === 0) {
      if (!displayName.trim()) return 'Name is required.';
      if (!age || Number(age) < 18) return 'You must be 18 or older.';
      if (!gender) return 'Please select your gender.';
      if (getInterestedInValues().length === 0) return 'Choose who you are interested in.';
      if (!cityRegion.trim()) return 'City / region is required.';
      if (selectedLanguages.length === 0) return 'Please add at least one language.';
    }

    if (currentStep === 1) {
      if (photos.length < 3) return 'Please upload 3 clear photos.';
      if (!bio.trim()) return 'Short bio is required.';
      if (verificationLoading) return 'Please wait while we verify your live selfie.';
      if (!verificationPhoto) return 'Please capture a live verification selfie.';
      if (!selfieVerified) return verificationStatus || 'Please verify that your live selfie matches your uploaded photos.';
    }

    if (currentStep === 2) {
      if (!personality) return 'Pick your personality vibe.';
      if (conversationStyles.length === 0) return 'Pick at least one conversation style.';
      if (!relationshipIntent) return 'Choose your relationship intent.';
    }

    if (currentStep === 3) {
      if (interests.length < 5) return 'Select all 5 interests to continue.';
      const hasSelectedGenre = interests.some(
        (interest) => (interestGenres[interest] ?? []).length > 0,
      );
      if (!hasSelectedGenre) {
        return 'Choose at least one genre for your selected interests.';
      }
    }

    if (currentStep === 5) {
      if (preferredEventTimes.length === 0) return 'Choose at least one preferred event time.';
      if (preferredSessionTypes.length === 0) return 'Choose at least one preferred session type.';
      if (!comfortableAgeMin || !comfortableAgeMax) return 'Enter a valid comfortable age range.';
      if (Number(comfortableAgeMin) < 18 || Number(comfortableAgeMin) > Number(comfortableAgeMax)) {
        return 'Enter a valid comfortable age range.';
      }
    }

    if (currentStep === 6 && !communityRulesAccepted) {
      return 'You must agree to the community rules.';
    }

    return '';
  }

  function handleNext() {
    const nextError = validateStep(step);
    if (nextError) {
      setError(nextError);
      return;
    }

    setError('');
    setStep((current) => current + 1);
  }

  async function handleFinish() {
    const nextError = validateStep(step);
    if (nextError) {
      setError(nextError);
      return;
    }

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
        languages: selectedLanguages,
        interests,
        interest_genres: interestGenres,
        avatar_url: photos[0] || null,
        additional_photo_urls: photos.slice(1),
        intro_video_url: null,
        age: Number(age),
        personality,
        conversation_styles: conversationStyles,
        humor_type: humorType || null,
        energy_match_preference: energyMatchPreference || null,
        relationship_intent: relationshipIntent,
        smoking: smoking || null,
        drinking: drinking || null,
        fitness_level: fitnessLevel || null,
        sleep_schedule: sleepSchedule || null,
        work_study_status: workStudyStatus || null,
        preferred_event_times: preferredEventTimes,
        preferred_session_types: preferredSessionTypes,
        comfortable_age_min: Number(comfortableAgeMin),
        comfortable_age_max: Number(comfortableAgeMax),
        phone_verified: phoneVerified,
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
    const files = Array.from(event.target.files ?? []).slice(0, 3);
    if (!files.length) return;

    try {
      const urls = await Promise.all(
        files.map((file) =>
          fileToOptimizedDataUrl(file, {
            maxWidth: 1280,
            maxHeight: 1280,
            quality: 0.82,
          }),
        ),
      );
      setPhotos(urls.slice(0, 3));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load those photos.');
    }
  }

  async function openCamera() {
    setCameraError('');
    setError('');
    setCameraFaceAligned(false);
    setCameraGuideText('Center your face inside the circle to capture.');
    setCameraAutoCaptureCountdown(0);
    alignmentStableCountRef.current = 0;
    autoCaptureLockRef.current = false;

    try {
      await ensureFaceApiModelsLoaded();

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError('Camera access was blocked or unavailable.');
    }
  }

  async function ensureFaceApiModelsLoaded() {
    if (!faceModelsPromiseRef.current) {
      faceModelsPromiseRef.current = Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_API_MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(FACE_API_MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(FACE_API_MODEL_URL),
      ]).catch((err) => {
        faceModelsPromiseRef.current = null;
        throw err;
      });
    }

    return faceModelsPromiseRef.current;
  }

  async function verifySelfieMatch(referencePhotos, livePhoto) {
    await ensureFaceApiModelsLoaded();

    const liveImage = await loadImageElement(livePhoto);
    const referenceImages = await Promise.all(
      referencePhotos.map((photo) => loadImageElement(photo)),
    );

    const detectionOptions = new faceapi.TinyFaceDetectorOptions({
      inputSize: 320,
      scoreThreshold: 0.5,
    });

    const referenceFaces = await Promise.all(
      referenceImages.map((image) =>
        faceapi
          .detectSingleFace(image, detectionOptions)
          .withFaceLandmarks()
          .withFaceDescriptor(),
      ),
    );
    const liveFace = await faceapi
      .detectSingleFace(liveImage, detectionOptions)
      .withFaceLandmarks()
      .withFaceDescriptor();

    const validReferenceFaces = referenceFaces.filter(Boolean);
    if (!validReferenceFaces.length) {
      throw new Error('At least one uploaded profile photo must contain one clear visible face.');
    }

    if (validReferenceFaces.length < Math.min(2, referencePhotos.length)) {
      throw new Error('Please upload clearer profile photos. At least two photos need one visible face each.');
    }

    if (!liveFace) {
      throw new Error('Your live camera selfie must contain one clear visible face.');
    }

    const distances = validReferenceFaces
      .map((referenceFace) =>
        Number(faceapi.euclideanDistance(referenceFace.descriptor, liveFace.descriptor)),
      )
      .sort((a, b) => a - b);
    const bestDistance = distances[0];
    const supportingMatches = distances.filter((distance) => distance <= FACE_SOFT_MATCH_THRESHOLD).length;
    const averageClosestDistance =
      distances.length >= 2 ? (distances[0] + distances[1]) / 2 : distances[0];
    const strictMatcher = new faceapi.FaceMatcher(
      [
        new faceapi.LabeledFaceDescriptors(
          'profile-photo',
          validReferenceFaces.map((face) => face.descriptor),
        ),
      ],
      FACE_MATCH_THRESHOLD,
    );
    const bestMatch = strictMatcher.findBestMatch(liveFace.descriptor);
    const matched =
      bestMatch.label !== 'unknown' &&
      bestDistance <= FACE_MATCH_THRESHOLD &&
      averageClosestDistance <= FACE_AVERAGE_MATCH_THRESHOLD &&
      supportingMatches >= Math.min(2, validReferenceFaces.length);

    return {
      matched,
      distance: bestDistance,
      averageDistance: averageClosestDistance,
      supportCount: supportingMatches,
    };
  }

  function closeCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    alignmentStableCountRef.current = 0;
    autoCaptureLockRef.current = false;
    setCameraFaceAligned(false);
    setCameraGuideText('Center your face inside the circle to capture.');
    setCameraAutoCaptureCountdown(0);
    setCameraOpen(false);
  }

  function captureVerificationPhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is not ready yet.');
      return;
    }

    if (!cameraFaceAligned) {
      setCameraError('Align your face inside the circle before capturing.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const maxWidth = 960;
    const maxHeight = 960;
    const scale = Math.min(1, maxWidth / canvas.width, maxHeight / canvas.height);
    const outputCanvas = document.createElement('canvas');
    outputCanvas.width = Math.max(1, Math.round(canvas.width * scale));
    outputCanvas.height = Math.max(1, Math.round(canvas.height * scale));
    const outputContext = outputCanvas.getContext('2d');

    if (!outputContext) {
      setCameraError('Could not process your selfie.');
      return;
    }

    outputContext.drawImage(canvas, 0, 0, outputCanvas.width, outputCanvas.height);
    const snapshot = outputCanvas.toDataURL('image/jpeg', 0.8);

    setVerificationPhoto(snapshot);
    setSelfieVerified(false);
    setVerificationStatus('');
    setCameraError('');
    closeCamera();
  }

  function removePhoto(index) {
    setPhotos((prev) => prev.filter((_, currentIndex) => currentIndex !== index));
  }

  function movePhotoToFront(index) {
    setPhotos((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const selected = prev[index];
      const remaining = prev.filter((_, currentIndex) => currentIndex !== index);
      return [selected, ...remaining];
    });
  }

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
  }, [cameraOpen]);

  useEffect(() => {
    if (!cameraOpen || !videoRef.current) return undefined;

    let cancelled = false;
    let timeoutId = null;

    const detectFaceAlignment = async () => {
      const video = videoRef.current;
      if (cancelled || !video || video.readyState < 2) {
        timeoutId = window.setTimeout(detectFaceAlignment, 250);
        return;
      }

      try {
        const detectionOptions = new faceapi.TinyFaceDetectorOptions({
          inputSize: 320,
          scoreThreshold: 0.5,
        });
        const face = await faceapi.detectSingleFace(video, detectionOptions);
        if (cancelled) return;

        if (!face?.box) {
          alignmentStableCountRef.current = 0;
          setCameraFaceAligned(false);
          setCameraAutoCaptureCountdown(0);
          setCameraGuideText('No face detected. Move your face into the oval.');
        } else {
          const { x, y, width, height } = face.box;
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
          const normalizedOvalDistance =
            ((faceCenterX - ovalCenterX) ** 2) / ((ovalRadiusX * 0.42) ** 2) +
            ((faceCenterY - ovalCenterY) ** 2) / ((ovalRadiusY * 0.42) ** 2);
          const faceWidthCoverage = width / ovalWidth;
          const faceHeightCoverage = height / ovalHeight;
          const aligned =
            normalizedOvalDistance <= 1 &&
            faceWidthCoverage >= 0.44 &&
            faceWidthCoverage <= 0.82 &&
            faceHeightCoverage >= 0.5 &&
            faceHeightCoverage <= 0.84;

          setCameraFaceAligned(aligned);
          if (aligned) {
            alignmentStableCountRef.current += 1;
            const countdown = Math.max(0, 4 - alignmentStableCountRef.current);
            setCameraAutoCaptureCountdown(countdown);
            if (countdown > 0) {
              setCameraGuideText(`Hold still inside the circle. Capturing in ${countdown}...`);
            } else {
              setCameraGuideText('Perfect. Capturing your live selfie now.');
            }
            if (alignmentStableCountRef.current >= 4 && !autoCaptureLockRef.current) {
              autoCaptureLockRef.current = true;
              captureVerificationPhoto();
              return;
            }
          } else if (faceWidthCoverage < 0.44 || faceHeightCoverage < 0.5) {
            alignmentStableCountRef.current = 0;
            setCameraAutoCaptureCountdown(0);
            setCameraGuideText('Move closer so your face fills the oval.');
          } else if (faceWidthCoverage > 0.82 || faceHeightCoverage > 0.84) {
            alignmentStableCountRef.current = 0;
            setCameraAutoCaptureCountdown(0);
            setCameraGuideText('Move a little back so your face fits inside the oval.');
          } else {
            alignmentStableCountRef.current = 0;
            setCameraAutoCaptureCountdown(0);
            setCameraGuideText('Center your face so it fills the oval evenly.');
          }
        }
      } catch {
        if (!cancelled) {
          alignmentStableCountRef.current = 0;
          setCameraFaceAligned(false);
          setCameraAutoCaptureCountdown(0);
          setCameraGuideText('We could not track your face. Hold still and try again.');
        }
      } finally {
        if (!cancelled) {
          timeoutId = window.setTimeout(detectFaceAlignment, 350);
        }
      }
    };

    detectFaceAlignment();

    return () => {
      cancelled = true;
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [cameraOpen]);

  useEffect(() => {
    setInterestGenres((prev) => {
      const next = {};

      for (const interest of interests) {
        if (prev[interest]?.length) {
          next[interest] = prev[interest];
        }
      }

      const prevKeys = Object.keys(prev).sort().join('||');
      const nextKeys = Object.keys(next).sort().join('||');
      return prevKeys === nextKeys ? prev : next;
    });

    setActiveInterestGenreEditor((current) => (
      current && interests.includes(current) ? current : null
    ));
  }, [interests]);

  useEffect(() => {
    if (!photos.length) {
      setSelfieVerified(Boolean(initialProfile?.selfie_verified));
    }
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
      setCameraError('');

      try {
        const result = await verifySelfieMatch(photos, verificationPhoto);
        if (cancelled) return;

        setSelfieVerified(result.matched);
        const nextStatus = result.matched
          ? 'Verified successfully. Your live selfie matched your uploaded photos.'
          : 'Verification failed. Please take another live camera photo.';
        setVerificationStatus(nextStatus);
        setVerificationPopup({
          tone: result.matched ? 'success' : 'error',
          title: result.matched ? 'Verified' : 'Verification Failed',
          message: nextStatus,
        });
        if (!result.matched) {
          setVerificationPhoto('');
        }
      } catch (err) {
        if (cancelled) return;
        const nextMessage = err.message || 'Could not verify your selfie yet.';
        setSelfieVerified(false);
        setVerificationPhoto('');
        setVerificationStatus(nextMessage);
        setVerificationPopup({
          tone: 'error',
          title: 'Verification Failed',
          message: nextMessage,
        });
      } finally {
        if (!cancelled) {
          setVerificationLoading(false);
        }
      }
    }

    runVerification();

    return () => {
      cancelled = true;
    };
  }, [photoSetSignature, verificationPhoto]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(0,0,0,0.8)' }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        className="relative w-full max-w-3xl bg-cloud border-4 border-ink shadow-neo flex flex-col overflow-hidden h-[min(88vh,860px)]"
      >
        {onClose && (
          <button
            onClick={onClose}
            className="absolute -top-4 -right-1 sm:-right-4 w-10 h-10 bg-alert text-cloud border-4 border-ink flex items-center justify-center hover:bg-sunny hover:text-ink active:translate-y-1 active:translate-x-1 shadow-neo z-10 cursor-pointer transition-colors"
          >
            <X size={18} strokeWidth={3} />
          </button>
        )}

        <div className="bg-sunny border-b-4 border-ink px-4 sm:px-5 py-2.5">
          <div className="flex items-center justify-between mb-1">
            <p className="font-pixel text-[8px] sm:text-[9px] uppercase tracking-widest text-ink/60">
              Step {step + 1} / {STEPS.length}
            </p>
            <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink/50">
              Public Room Setup
            </p>
          </div>
          <h2 className="font-pixel text-sm sm:text-base text-ink mt-1">{STEPS[step]}</h2>
          <div className="mt-3 h-2 bg-ink/20 border-2 border-ink overflow-hidden">
            <div
              className="h-full bg-ink transition-all duration-300"
              style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
            />
          </div>
        </div>

        <div
          className={`px-4 sm:px-5 py-2.5 sm:py-3 flex-1 min-h-0 ${
            stepNeedsScroll ? 'overflow-y-auto' : 'overflow-y-hidden'
          }`}
        >
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div
                key="step0"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
              >
                <StepFrame>
                  <p className="font-sans text-xs sm:text-sm text-ink/60">
                    Keep it smooth and only add what helps with matching, safety, comfort, and conversation quality.
                  </p>

                  <div className="grid md:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <PixelLabel>Name *</PixelLabel>
                      <PixelInput
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Enter your name"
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
                      <p className="font-sans text-[11px] text-ink/45 mt-1">
                        {age ? `${age} years old` : '18+ required'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Gender *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {GENDER_OPTIONS.map(({ value, label }) => (
                        <ChipButton key={value} active={gender === value} onClick={() => setGender(value)}>
                          {label}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Interested In *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {INTERESTED_IN_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={interestedIn.includes(option)}
                          onClick={() => toggleInterestedInOption(option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                    {interestedIn.includes('Custom') ? (
                      <div className="mt-3">
                        <PixelInput
                          value={interestedInCustom}
                          onChange={(e) => setInterestedInCustom(e.target.value)}
                          placeholder="Custom options, comma separated"
                        />
                      </div>
                    ) : null}
                  </div>

                  <div className="grid md:grid-cols-2 gap-3 sm:gap-4">
                    <div>
                      <PixelLabel>City *</PixelLabel>
                      <PixelInput
                        value={cityRegion}
                        onChange={(e) => setCityRegion(e.target.value)}
                        placeholder="Your city"
                        maxLength={120}
                      />
                    </div>

                    <div>
                      <PixelLabel>Language(s) Spoken *</PixelLabel>
                      <div className="grid gap-2">
                        <PixelInput
                          value={languageQuery}
                          onChange={(e) => setLanguageQuery(e.target.value)}
                          placeholder="Type a language"
                        />
                        {languageSuggestions.length > 0 ? (
                          <div className="flex flex-wrap gap-2 border-4 border-ink bg-cloud px-2 py-2">
                            {languageSuggestions.map((language) => (
                              <ChipButton
                                key={language}
                                className="min-h-0 px-2 py-1 text-[7px] sm:text-[8px]"
                                onClick={() => addLanguage(language)}
                              >
                                {language}
                              </ChipButton>
                            ))}
                          </div>
                        ) : null}
                        {selectedLanguages.length > 0 ? (
                          <div className="flex flex-wrap gap-2 border-4 border-ink bg-sunny/15 px-2 py-2">
                            {selectedLanguages.map((language) => (
                              <button
                                key={language}
                                type="button"
                                onClick={() => removeLanguage(language)}
                                className="border-2 border-ink bg-cloud px-2 py-1 font-pixel text-[7px] sm:text-[8px] uppercase text-ink"
                              >
                                {language} x
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </StepFrame>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <p className="font-sans text-xs sm:text-sm text-ink/60">
                    Upload exactly 3 clear photos in one place. Use the camera check to verify that the photos are authentic.
                  </p>

                  <div className="grid gap-3">
                    {photos.length > 0 || verificationPhoto ? (
                      <div>
                        <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink/60 mb-2">Photo Preview</p>
                        <div className="grid grid-cols-3 gap-3">
                          {[0, 1, 2].map((slot) => {
                            const photo = photos[slot];
                            return photo ? (
                              <div key={`${photo.slice(0, 24)}-${slot}`} className="grid justify-items-start gap-1">
                                <MediaTile src={photo} onRemove={() => removePhoto(slot)} />
                                <div>
                                  <PixelButton
                                    variant={slot === 0 ? 'primary' : 'secondary'}
                                    className="px-1 py-0 text-[7px] sm:text-[8px] min-h-0 leading-none"
                                    onClick={() => movePhotoToFront(slot)}
                                  >
                                    {slot === 0 ? 'Main' : 'Make Main'}
                                  </PixelButton>
                                </div>
                              </div>
                            ) : (
                              <div
                                key={`empty-${slot}`}
                                className="w-16 h-16 sm:w-20 sm:h-20 border-4 border-dashed border-ink bg-ink/5 flex items-center justify-center text-ink/30"
                              >
                                <ImagePlus size={18} />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <div className="grid gap-3">
                      {photos.length < 3 ? (
                        <div>
                          <PixelLabel>Upload 3 Photos *</PixelLabel>
                          <label className="flex items-center justify-center gap-2 border-4 border-dashed border-ink bg-cloud px-3 py-2.5 cursor-pointer">
                            <ImagePlus size={18} />
                            <span className="font-pixel text-[8px] sm:text-[9px] uppercase">Choose 3 photos</span>
                            <input type="file" accept="image/*" multiple className="hidden" onChange={handlePrimaryPhotoChange} />
                          </label>
                          <p className="font-sans text-[11px] text-ink/45 mt-2">
                            {photos.length} / 3 uploaded
                          </p>
                        </div>
                      ) : null}

                      <div className="border-4 border-ink bg-action/10 px-2.5 py-2">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">Camera Authenticity Check</p>
                            <p className="font-sans text-[10px] leading-4 text-ink/55 mt-1">
                              {selfieVerified
                                ? 'Your live camera authentication is complete.'
                                : 'Capture a live selfie and compare it with your main uploaded photo.'}
                            </p>
                          </div>
                          {!selfieVerified ? (
                            <PixelButton
                              variant="action"
                              className="px-2.5 py-1.5 text-[8px] sm:text-[9px] shrink-0 self-start"
                              onClick={openCamera}
                              disabled={verificationLoading}
                            >
                              <Camera size={14} />
                              {verificationLoading ? 'Verifying...' : 'Open Camera'}
                            </PixelButton>
                          ) : (
                            <div className="border-2 border-ink bg-grass/20 px-2 py-1 font-pixel text-[8px] uppercase text-grass">
                              Verified
                            </div>
                          )}
                        </div>

                        {cameraOpen ? (
                          <div className="mt-2.5 grid gap-2">
                            <div className="relative border-4 border-ink overflow-hidden bg-ink/10 aspect-[4/5] sm:aspect-[5/4]">
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="w-full h-full bg-ink object-cover scale-x-[-1]"
                              />
                              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                <div
                                  className={`rounded-[50%] border-[2px] ${
                                    cameraFaceAligned ? 'border-grass' : 'border-cloud'
                                  } bg-transparent shadow-[0_0_0_9999px_rgba(15,23,42,0.48),0_0_30px_rgba(255,255,255,0.18)] transition-colors duration-150`}
                                  style={{ width: '68%', height: '78%' }}
                                />
                              </div>
                              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
                                <div className="border-2 border-ink bg-cloud/90 px-2 py-1 font-pixel text-[8px] uppercase tracking-wide text-ink">
                                  Place your face inside the oval
                                </div>
                              </div>
                            </div>
                            <p className={`font-sans text-[11px] ${cameraFaceAligned ? 'text-grass' : 'text-ink/65'}`}>
                              {cameraGuideText}
                            </p>
                            {cameraAutoCaptureCountdown > 0 ? (
                              <p className="font-pixel text-[8px] uppercase text-ink/55">
                                Auto capture starts when your face stays inside the transparent oval.
                              </p>
                            ) : null}
                            <div className="flex gap-2 justify-end">
                              <PixelButton variant="secondary" className="px-3 py-2 text-[8px] sm:text-[9px]" onClick={closeCamera}>
                                Cancel
                              </PixelButton>
                              <PixelButton
                                variant="primary"
                                className="px-3 py-2 text-[8px] sm:text-[9px]"
                                onClick={captureVerificationPhoto}
                                disabled={!cameraFaceAligned || cameraAutoCaptureCountdown > 0}
                              >
                                Capture Now
                              </PixelButton>
                            </div>
                          </div>
                        ) : null}

                        {cameraError ? (
                          <p className="font-sans text-[11px] text-alert mt-2">{cameraError}</p>
                        ) : null}
                      </div>

                      <div>
                        <PixelLabel>Short Bio *</PixelLabel>
                        <PixelTextarea
                          value={bio}
                          onChange={(e) => setBio(e.target.value.slice(0, 120))}
                          placeholder="Coffee addict who loves deep talks."
                          maxLength={120}
                          rows={cameraOpen ? 3 : 4}
                          className="py-2 text-xs sm:text-sm"
                        />
                        <p className="font-sans text-[10px] text-ink/40 mt-1 text-right">{bio.length}/120</p>
                      </div>

                      <div className="border-4 border-ink bg-sunny/20 px-3 py-2.5">
                        <p className="font-sans text-xs text-ink/70">Examples:</p>
                        <p className="font-sans text-xs text-ink mt-1.5">"Coffee addict who loves deep talks."</p>
                        <p className="font-sans text-xs text-ink mt-1">"Engineer by day, musician by night."</p>
                      </div>
                    </div>
                  </div>
                </StepFrame>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <div>
                    <PixelLabel>Personality *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {PERSONALITY_OPTIONS.map((option) => (
                        <ChipButton key={option} active={personality === option} onClick={() => setPersonality(option)}>
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Conversation Style *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {CONVERSATION_STYLE_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={conversationStyles.includes(option)}
                          onClick={() => toggleItem(setConversationStyles, option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Humor Type</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {HUMOR_TYPE_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={humorType === option}
                          onClick={() => setHumorType(option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Energy Match Preference</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {ENERGY_MATCH_PREFERENCE_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={energyMatchPreference === option}
                          onClick={() => setEnergyMatchPreference(option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Relationship Intent *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {RELATIONSHIP_INTENT_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={relationshipIntent === option}
                          onClick={() => setRelationshipIntent(option)}
                          className="w-full sm:w-[12.5rem] text-left justify-start whitespace-normal leading-4"
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>
                </StepFrame>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <p className="font-sans text-xs sm:text-sm text-ink/60">
                    Select 5 max so prompts and room activities stay relevant.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {INTEREST_OPTIONS.map((label) => (
                      <ChipButton
                        key={label}
                        active={interests.includes(label)}
                        onClick={() => toggleInterestOption(label)}
                      >
                        {label}
                      </ChipButton>
                    ))}
                  </div>
                  <p className="font-pixel text-[8px] text-ink/50 uppercase">
                    {interests.length} / 5 selected
                  </p>

                  {interests.length > 0 ? (
                    <div className="border-4 border-ink bg-cloud px-2.5 py-2.5">
                      {activeInterestGenreEditor ? (
                        <div className="border-4 border-ink bg-sunny/15 px-2.5 py-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">
                                {activeInterestGenreEditor} Genres
                              </p>
                              <p className="mt-1 font-sans text-[11px] text-ink/55">
                                Choose what you like, then click Done.
                              </p>
                            </div>
                            <PixelButton
                              variant="secondary"
                              className="px-2.5 py-1.5 text-[8px] sm:text-[9px]"
                              onClick={() => setActiveInterestGenreEditor(null)}
                            >
                              Done
                            </PixelButton>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-2">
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

                          <p className="mt-2 font-pixel text-[8px] uppercase text-ink/50">
                            {(interestGenres[activeInterestGenreEditor] ?? []).length} / 5 selected
                          </p>
                        </div>
                      ) : null}

                      {Object.values(interestGenres).some((genres) => genres.length > 0) ? (
                        <div className="mt-2.5 px-2.5 py-2">
                          <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">
                            Selected Genres
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {interests
                              .filter((interest) => (interestGenres[interest] ?? []).length > 0)
                              .map((interest) => (
                                <div
                                  key={`summary-${interest}`}
                                  className="border-2 border-ink bg-cloud px-2 py-1.5"
                                >
                                  <p className="font-pixel text-[7px] uppercase text-ink">{interest}</p>
                                  <p className="mt-0.5 font-sans text-[10px] leading-4 text-ink/65">
                                    {interestGenres[interest].join(', ')}
                                  </p>
                                </div>
                              ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </StepFrame>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <p className="font-sans text-xs sm:text-sm text-ink/60">
                    Optional but useful.
                  </p>

                  <div className="grid md:grid-cols-2 gap-3">
                    <div>
                      <PixelLabel>Smoking</PixelLabel>
                      <div className="flex flex-wrap gap-2">
                        {SMOKING_OPTIONS.map((option) => (
                          <ChipButton key={option} active={smoking === option} onClick={() => setSmoking(option)}>
                            {option}
                          </ChipButton>
                        ))}
                      </div>
                    </div>

                    <div>
                      <PixelLabel>Drinking</PixelLabel>
                      <div className="flex flex-wrap gap-2">
                        {DRINKING_OPTIONS.map((option) => (
                          <ChipButton key={option} active={drinking === option} onClick={() => setDrinking(option)}>
                            {option}
                          </ChipButton>
                        ))}
                      </div>
                    </div>

                    <div>
                      <PixelLabel>Fitness Level</PixelLabel>
                      <div className="flex flex-wrap gap-2">
                        {FITNESS_OPTIONS.map((option) => (
                          <ChipButton key={option} active={fitnessLevel === option} onClick={() => setFitnessLevel(option)}>
                            {option}
                          </ChipButton>
                        ))}
                      </div>
                    </div>

                    <div>
                      <PixelLabel>Sleep Schedule</PixelLabel>
                      <div className="flex flex-wrap gap-2">
                        {SLEEP_OPTIONS.map((option) => (
                          <ChipButton key={option} active={sleepSchedule === option} onClick={() => setSleepSchedule(option)}>
                            {option}
                          </ChipButton>
                        ))}
                      </div>
                    </div>

                    <div>
                      <PixelLabel>Work/Study Status</PixelLabel>
                      <div className="flex flex-wrap gap-2">
                        {WORK_STUDY_STATUS_OPTIONS.map((option) => (
                          <ChipButton
                            key={option}
                            active={workStudyStatus === option}
                            onClick={() => setWorkStudyStatus(option)}
                          >
                            {option}
                          </ChipButton>
                        ))}
                      </div>
                    </div>
                  </div>
                </StepFrame>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div
                key="step5"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <div>
                    <PixelLabel>Preferred Event Time *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {EVENT_TIME_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={preferredEventTimes.includes(option)}
                          onClick={() => toggleItem(setPreferredEventTimes, option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div>
                    <PixelLabel>Preferred Session Type *</PixelLabel>
                    <div className="flex flex-wrap gap-2">
                      {SESSION_TYPE_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={preferredSessionTypes.includes(option)}
                          onClick={() => toggleItem(setPreferredSessionTypes, option)}
                        >
                          {option}
                        </ChipButton>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <div className="w-full sm:w-[10rem]">
                      <PixelLabel>AGE MIN *</PixelLabel>
                      <PixelInput
                        type="number"
                        min={18}
                        max={99}
                        className="w-full"
                        value={comfortableAgeMin}
                        onChange={(e) => setComfortableAgeMin(e.target.value)}
                      />
                    </div>
                    <div className="w-full sm:w-[10rem]">
                      <PixelLabel>AGE MAX *</PixelLabel>
                      <PixelInput
                        type="number"
                        min={18}
                        max={99}
                        className="w-full"
                        value={comfortableAgeMax}
                        onChange={(e) => setComfortableAgeMax(e.target.value)}
                      />
                    </div>
                  </div>
                </StepFrame>
              </motion.div>
            )}

            {step === 6 && (
              <motion.div
                key="step6"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="h-full min-h-0"
              >
                <StepFrame>
                  <ToggleRow
                    label="Email verified"
                    value={emailVerified}
                    disabled
                    hint={emailVerified ? 'Already verified on your account.' : 'Verify your account email to unlock this badge.'}
                  />
                  <ToggleRow
                    label="Phone verified"
                    value={phoneVerified}
                    onChange={setPhoneVerified}
                    hint="Optional right now."
                  />
                  <ToggleRow
                    label="Selfie verification badge"
                    value={selfieVerified}
                    disabled
                    hint={
                      selfieVerified
                        ? 'Verified using your live camera selfie and main profile photo.'
                        : verificationPhoto
                          ? verificationStatus || 'Verification pending.'
                          : 'Capture a live selfie in the Profile Media step.'
                    }
                  />
                  <ToggleRow
                    label="Agree to community rules"
                    value={communityRulesAccepted}
                    onChange={setCommunityRulesAccepted}
                    hint="Required before entering the Public Room."
                  />
                </StepFrame>
              </motion.div>
            )}
          </AnimatePresence>

          {error ? (
            <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:text-sm mt-4 font-sans">
              {error}
            </div>
          ) : null}
        </div>

        <div className="border-t-4 border-ink px-4 sm:px-5 py-2.5 flex justify-between items-center gap-3 bg-cloud shrink-0">
          {step > 0 ? (
            <PixelButton
              variant="secondary"
              className="min-w-[112px]"
              onClick={() => { setError(''); setStep((current) => current - 1); }}
            >
              Back
            </PixelButton>
          ) : (
            <div className="min-w-[112px]" />
          )}

          {step < STEPS.length - 1 ? (
            <PixelButton
              variant="primary"
              className="min-w-[112px]"
              onClick={handleNext}
              disabled={
                (step === 1 && (
                  verificationLoading ||
                  !verificationPhoto ||
                  !selfieVerified
                )) ||
                (step === 3 && (
                  interests.length < 5 ||
                  !interests.some((interest) => (interestGenres[interest] ?? []).length > 0)
                ))
              }
            >
              Next
            </PixelButton>
          ) : (
            <PixelButton variant="action" className="min-w-[112px]" onClick={handleFinish} disabled={loading}>
              {loading ? 'Saving...' : 'Enter Public Room'}
            </PixelButton>
          )}
        </div>

        <AnimatePresence>
          {verificationPopup ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-ink/55 p-4"
            >
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className="w-full max-w-sm border-4 border-ink bg-cloud p-4 shadow-neo-lg"
              >
                <p className="font-pixel text-[9px] uppercase text-ink/55">
                  Camera Authentication
                </p>
                <p className={`mt-2 font-pixel text-xs uppercase ${
                  verificationPopup.tone === 'success' ? 'text-grass' : 'text-alert'
                }`}>
                  {verificationPopup.title}
                </p>
                <p className="mt-2 font-sans text-sm text-ink/80">
                  {verificationPopup.message}
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <PixelButton
                    variant={verificationPopup.tone === 'success' ? 'primary' : 'action'}
                    className="px-3 py-2 text-[8px] sm:text-[9px]"
                    onClick={() => setVerificationPopup(null)}
                  >
                    {verificationPopup.tone === 'success' ? 'OK' : 'Try Again'}
                  </PixelButton>
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
