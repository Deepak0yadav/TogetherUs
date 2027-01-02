import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import * as faceapi from "@vladmandic/face-api";
import {
  Camera,
  Check,
  Crop,
  ImagePlus,
  Lock,
  Music2,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelTextarea,
} from "./PixelUIComponents";
import {
  searchProfileAnthemTracks,
  upsertMyPublicProfileFormData,
  verifySelfieForProfile,
} from "../api/client";
import ProfileAnthemMiniPlayer from "./ProfileAnthemMiniPlayer";

const INTEREST_OPTIONS = [
  "Music",
  "Movies",
  "Gaming",
  "Fitness",
  "Travel",
  "Books",
  "Anime",
  "Art",
  "Food",
];
const INTEREST_GENRE_OPTIONS = {
  Music: [
    "Pop",
    "Rock",
    "Hip Hop",
    "Classical",
    "Indie",
    "Lo-fi",
    "EDM",
    "Jazz",
  ],
  Movies: [
    "Action",
    "Comedy",
    "Romance",
    "Thriller",
    "Sci-Fi",
    "Drama",
    "Horror",
    "Documentary",
  ],
  Gaming: [
    "FPS",
    "Battle Royale",
    "RPG",
    "Story Games",
    "Sports",
    "Racing",
    "Strategy",
    "Co-op",
  ],
  Fitness: [
    "Gym",
    "Yoga",
    "Running",
    "Home Workouts",
    "Sports Training",
    "Cycling",
    "Pilates",
    "Dance Fitness",
  ],
  Travel: [
    "Road Trips",
    "Mountains",
    "Beaches",
    "City Breaks",
    "Luxury",
    "Backpacking",
    "Food Trips",
    "Adventure",
  ],
  Books: [
    "Fiction",
    "Romance",
    "Mystery",
    "Fantasy",
    "Self-help",
    "Biography",
    "Poetry",
    "Non-fiction",
  ],
  Anime: [
    "Shonen",
    "Slice of Life",
    "Romance",
    "Fantasy",
    "Psychological",
    "Comedy",
    "Sports",
    "Action",
  ],
  Art: [
    "Sketching",
    "Digital Art",
    "Painting",
    "Photography",
    "Crafts",
    "Illustration",
    "Street Art",
    "Design",
  ],
  Food: [
    "Street Food",
    "Desserts",
    "Healthy",
    "Cafe Hopping",
    "Spicy",
    "Baking",
    "Veg",
    "Global Cuisine",
  ],
};

const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];
const INTERESTED_IN_OPTIONS = ["Men", "Women", "Other", "Everyone"];
const RELATIONSHIP_INTENT_OPTIONS = [
  { value: "Serious relationship", label: "Serious" },
  { value: "Casual dating", label: "Casual" },
  { value: "New friends first", label: "Friends" },
  { value: "Open to see where it goes", label: "Open" },
];
const VIBE_TAG_OPTIONS = [
  "Night Owl",
  "Study Dates",
  "Music Nerd",
  "Movie Marathons",
  "Bookworm",
  "Gaming",
  "Gym Rat",
  "Cafe Hopping",
  "Deep Talks",
  "Anime Nights",
  "Road Trips",
  "Foodie",
  "Creative Soul",
  "Pet Lover",
  "Early Bird",
  "Techie",
  "Concerts",
  "Long Walks",
  "Binge Watcher",
  "Casual Gamer",
  "Cozy Vibes",
  "Beach Days",
  "Board Games",
  "Gym Buddy",
  "Coffee Runs",
  "Tea Person",
  "Brunch Lover",
  "Night Drives",
  "City Explorer",
  "Nature Trails",
  "Food Adventures",
  "Photography",
  "Painting",
  "Coding",
  "Karaoke",
  "Dancing",
  "Meditation",
  "Mindfulness",
  "Self Care",
  "Plant Parent",
  "Dog Person",
  "Cat Person",
  "Skincare",
  "Fashion",
  "Sneakerhead",
  "Late Night Chats",
  "Sunrise Chaser",
  "Thrifting",
  "Volunteering",
  "Museums",
  "Live Sports",
  "Festival Goer",
  "K-Pop",
  "Hip Hop",
  "Lo-fi",
  "Rock Fan",
  "Indie",
  "Ramen Runs",
  "Baking",
  "Street Food",
  "Travel Buddy",
  "Weekend Trips",
  "Study Buddy",
  "Work Mode",
  "Chill Mode",
];
const FACE_API_MODEL_URL =
  "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";
const CAMERA_VIDEO_CONSTRAINTS = {
  facingMode: "user",
  width: { ideal: 640, max: 960 },
  height: { ideal: 480, max: 720 },
  frameRate: { ideal: 30, max: 30 },
};
const HEAD_TURN_THRESHOLD = 0.34;
const HEAD_CENTER_MIN = 0.4;
const HEAD_CENTER_MAX = 0.6;
const LIVENESS_CHALLENGES = [
  { id: "center", label: "Center", hint: "Look straight at the camera" },
  {
    id: "turn_left",
    label: "Turn Left",
    hint: "Slowly turn your head to the left",
  },
  {
    id: "turn_right",
    label: "Turn Right",
    hint: "Now turn your head to the right",
  },
];
const STEPS = [
  "The Basics & Background",
  "Your Look & Verification",
  "Your Vibe & Interests",
];
const CARD_PHOTO_RATIO = 6 / 5;
const CROP_OUTPUT_WIDTH = 900;
const RETRO_FIELD_CLASS =
  "h-11 w-full rounded-none border-4 border-black bg-white px-3 font-sans text-sm text-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] focus:outline-none";
const CITY_SEARCH_MIN_LENGTH = 2;
const CITY_SEARCH_LIMIT = 12;
let globalCityOptionsPromise = null;

async function loadGlobalCityOptions() {
  if (!globalCityOptionsPromise) {
    globalCityOptionsPromise = import("country-state-city")
      .then(({ City, Country }) => {
        const countryNameByCode = new Map(
          Country.getAllCountries().map((country) => [
            country.isoCode,
            country.name,
          ]),
        );
        const uniqueOptions = new Map();
        for (const city of City.getAllCities()) {
          const cityName = String(city?.name || "").trim();
          const countryName = String(
            countryNameByCode.get(city?.countryCode) || city?.countryCode || "",
          ).trim();
          if (!cityName || !countryName) continue;
          const label = `${cityName}, ${countryName}`;
          const key = label.toLowerCase();
          if (uniqueOptions.has(key)) continue;
          uniqueOptions.set(key, {
            city: cityName,
            country: countryName,
            label,
            cityLower: cityName.toLowerCase(),
            countryLower: countryName.toLowerCase(),
            searchLower: `${cityName} ${countryName}`.toLowerCase(),
          });
        }
        return Array.from(uniqueOptions.values());
      })
      .catch((error) => {
        globalCityOptionsPromise = null;
        throw error;
      });
  }
  return globalCityOptionsPromise;
}

function findMatchingCities(cityOptions, rawQuery) {
  const query = String(rawQuery || "")
    .trim()
    .toLowerCase();
  if (query.length < CITY_SEARCH_MIN_LENGTH) return [];

  const tokens = query.split(/\s+/).filter(Boolean);
  const matches = [];
  for (const option of cityOptions) {
    if (!tokens.every((token) => option.searchLower.includes(token))) continue;

    let score = 0;
    if (option.cityLower.startsWith(query)) score += 4;
    if (option.countryLower.startsWith(query)) score += 2;
    if (option.searchLower === query) score += 8;
    if (option.cityLower.includes(query)) score += 1;
    matches.push({ option, score });
  }

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.option.city.localeCompare(b.option.city) ||
      a.option.country.localeCompare(b.option.country),
  );
  return matches.slice(0, CITY_SEARCH_LIMIT).map((entry) => entry.option);
}

function PixelSelectField({
  value,
  onChange,
  options,
  placeholder,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target))
        setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const selectedLabel = (() => {
    if (!value || !options.length) return null;
    if (typeof options[0] === "string") return value;
    const match = options.find((o) => o.value === value);
    return match ? match.label : null;
  })();

  return (
    <div
      ref={containerRef}
      className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${RETRO_FIELD_CLASS} pr-10 text-left ${!value ? "text-black/40" : "text-black"}`}>
        {selectedLabel || placeholder || "Select..."}
      </button>
      <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
        <span
          className={`block h-2.5 w-2.5 border-b-[3px] border-r-[3px] border-black transition-transform duration-150 ${open ? "-rotate-[135deg] translate-y-[3px]" : "rotate-45"}`}
        />
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden border-4 border-black bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
          {placeholder && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="w-full border-b-2 border-black/10 px-3 py-2.5 text-left font-pixel text-[8px] uppercase text-black/35 hover:bg-[#FFD12B] hover:text-black">
              {placeholder}
            </button>
          )}
          {options.map((option) => {
            const optValue = typeof option === "string" ? option : option.value;
            const optLabel = typeof option === "string" ? option : option.label;
            const isSelected = optValue === value;
            return (
              <button
                key={optValue}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(optValue);
                  setOpen(false);
                }}
                className={`w-full border-b border-black/10 px-3 py-2.5 text-left font-pixel text-[9px] uppercase last:border-b-0 ${isSelected ? "bg-[#FFD12B] text-black" : "text-black hover:bg-[#FFD12B]"}`}>
                {optLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

function loadImageFromUrl(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load image."));
    image.src = src;
  });
}

async function fileToOptimizedDataUrl(
  file,
  { maxWidth = 1280, maxHeight = 1280, quality = 0.82 } = {},
) {
  const originalSrc = await readFileAsDataUrl(file);
  const image = await loadImageFromUrl(originalSrc);
  const scale = Math.min(1, maxWidth / image.width, maxHeight / image.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare your photo.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

function dataUrlToFile(dataUrl, filename) {
  const [meta, data] = String(dataUrl).split(",");
  const match = /data:(.*?);/i.exec(meta || "");
  const mime = match?.[1] || "image/jpeg";
  const binary = atob(data || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

function clampValue(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getBaseScale(cropBox, imageSize) {
  if (
    !cropBox?.width ||
    !cropBox?.height ||
    !imageSize?.width ||
    !imageSize?.height
  )
    return 1;
  return Math.max(
    cropBox.width / imageSize.width,
    cropBox.height / imageSize.height,
  );
}

function clampCropOffset(offset, cropBox, imageSize, zoom) {
  if (
    !cropBox?.width ||
    !cropBox?.height ||
    !imageSize?.width ||
    !imageSize?.height
  )
    return offset;
  const baseScale = getBaseScale(cropBox, imageSize);
  const scaledWidth = imageSize.width * baseScale * zoom;
  const scaledHeight = imageSize.height * baseScale * zoom;
  const maxX = (scaledWidth - cropBox.width) / 2;
  const maxY = (scaledHeight - cropBox.height) / 2;
  return {
    x: clampValue(offset.x, -maxX, maxX),
    y: clampValue(offset.y, -maxY, maxY),
  };
}

function buildCroppedDataUrl(image, cropBox, offset, zoom) {
  const baseScale = getBaseScale(cropBox, {
    width: image.width,
    height: image.height,
  });
  const scale = baseScale * zoom;
  const scaledWidth = image.width * scale;
  const scaledHeight = image.height * scale;
  const startX = (cropBox.width - scaledWidth) / 2 + offset.x;
  const startY = (cropBox.height - scaledHeight) / 2 + offset.y;
  const sourceX = clampValue((0 - startX) / scale, 0, image.width);
  const sourceY = clampValue((0 - startY) / scale, 0, image.height);
  const sourceWidth = clampValue(
    cropBox.width / scale,
    1,
    image.width - sourceX,
  );
  const sourceHeight = clampValue(
    cropBox.height / scale,
    1,
    image.height - sourceY,
  );

  const outputWidth = CROP_OUTPUT_WIDTH;
  const outputHeight = outputWidth;
  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not crop that photo.");
  ctx.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    outputWidth,
    outputHeight,
  );
  return canvas.toDataURL("image/jpeg", 0.88);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src && !src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image."));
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
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getInterestedInDropdownValue(values) {
  if (!Array.isArray(values) || !values.length) return "";
  return INTERESTED_IN_OPTIONS.find((option) => values.includes(option)) || "";
}

function calculateAgeFromDob(value) {
  if (!value) return "";
  const dob = new Date(value);
  if (Number.isNaN(dob.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDelta = now.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate()))
    age -= 1;
  return age;
}

function deriveDobFromAge(ageValue) {
  const numericAge = Number(ageValue);
  if (!Number.isFinite(numericAge) || numericAge < 18) return "";
  const today = new Date();
  const derived = new Date(
    today.getFullYear() - numericAge,
    today.getMonth(),
    today.getDate(),
  );
  return derived.toISOString().slice(0, 10);
}

function isLikelyPlayableAudioUrl(value) {
  const url = String(value || "").trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/i.test(parsed.protocol)) return false;
  } catch {
    return false;
  }
  return (
    /\.(mp3|m4a|aac|wav|oga|ogg)(\?|$)/i.test(url) ||
    /(itunes\.apple\.com|mzstatic\.com)/i.test(url)
  );
}

function sanitizeInterestGenresMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next = {};
  for (const [interest, genres] of Object.entries(value)) {
    if (!INTEREST_OPTIONS.includes(interest) || !Array.isArray(genres))
      continue;
    const allowedGenres = INTEREST_GENRE_OPTIONS[interest] ?? [];
    const uniqueGenres = [];
    for (const genre of genres) {
      if (typeof genre !== "string") continue;
      if (!allowedGenres.includes(genre) || uniqueGenres.includes(genre))
        continue;
      uniqueGenres.push(genre);
      if (uniqueGenres.length >= 5) break;
    }
    if (uniqueGenres.length) next[interest] = uniqueGenres;
  }
  return next;
}

const CONFIDENCE_CONFIG = {
  high: {
    label: "Strong Match",
    bars: 3,
    color: "text-grass",
    barColor: "bg-grass",
    border: "border-grass",
    bg: "bg-grass/10",
  },
  medium: {
    label: "Weak Match",
    bars: 1,
    color: "text-sunny",
    barColor: "bg-sunny",
    border: "border-sunny",
    bg: "bg-sunny/10",
  },
  none: {
    label: "No Match",
    bars: 0,
    color: "text-alert",
    barColor: "bg-alert",
    border: "border-alert",
    bg: "bg-alert/10",
  },
};

function VerificationResultCard({ photo, matched, loading, result, status }) {
  if (loading || result === null) {
    return (
      <div className="mt-2 flex items-center gap-2 border-2 border-ink/30 bg-cloud px-2 py-1.5 animate-pulse">
        <div className="h-10 w-10 shrink-0 border-2 border-ink/30 bg-ink/10" />
        <p className="font-pixel text-[8px] uppercase text-ink/50">
          Verifying face match...
        </p>
      </div>
    );
  }

  if (matched) {
    return (
      <div className="mt-2 border-4 border-black bg-[#10b981] px-3 py-3 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
        <p className="font-pixel text-[9px] uppercase leading-relaxed text-black">
          Verified
        </p>
      </div>
    );
  }

  const cfg = CONFIDENCE_CONFIG[result?.confidence ?? "none"];
  return (
    <div
      className={`mt-2 border-4 border-black ${cfg.bg} px-3 py-2 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]`}>
      <div className="flex items-center gap-2">
        <img
          src={photo}
          alt="Selfie"
          className="h-10 w-10 shrink-0 border-2 border-black object-cover"
        />
        <div className="min-w-0 flex-1">
          <p className={`font-pixel text-[8px] uppercase ${cfg.color}`}>
            {cfg.label}
          </p>
          {!matched && status && (
            <p className="mt-0.5 font-sans text-[10px] leading-tight text-alert">
              {status}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function normalizePhotoList(...values) {
  const photos = [];
  const pushPhoto = (value) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    if (text) photos.push(text);
  };

  values.forEach((value) => {
    if (Array.isArray(value)) {
      value.forEach(pushPhoto);
      return;
    }
    pushPhoto(value);
  });

  return [...new Set(photos)].slice(0, 3);
}

export default function PublicProfileStepper({
  onComplete,
  onClose,
  initialProfile = null,
}) {
  const isEditMode = Boolean(initialProfile?.id);
  useEffect(() => {
    console.log("[Stepper] MOUNTED");
    return () => console.log("[Stepper] UNMOUNTED — check call stack");
  }, []);

  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(
    initialProfile?.display_name ?? "",
  );
  const [ageInput, setAgeInput] = useState(
    initialProfile?.date_of_birth
      ? String(calculateAgeFromDob(initialProfile.date_of_birth))
      : "",
  );
  const [gender, setGender] = useState(initialProfile?.gender ?? "");
  const [interestedIn, setInterestedIn] = useState(
    initialProfile?.interested_in ?? [],
  );
  const [interestedInCustom, setInterestedInCustom] = useState("");
  const [cityRegion, setCityRegion] = useState(
    initialProfile?.city_region ?? "",
  );
  const [citySearchInput, setCitySearchInput] = useState(
    initialProfile?.city_region ?? "",
  );
  const [citySearchResults, setCitySearchResults] = useState([]);
  const [citySearchOpen, setCitySearchOpen] = useState(false);
  const [citySearchLoading, setCitySearchLoading] = useState(false);
  const [citySearchError, setCitySearchError] = useState("");
  const [currentQuest, setCurrentQuest] = useState(
    initialProfile?.work_study_status ?? "",
  );
  const [photos, setPhotos] = useState(() => {
    return normalizePhotoList(
      initialProfile?.avatar_url,
      initialProfile?.additional_photo_urls,
    );
  });
  const [photoFiles, setPhotoFiles] = useState(() => [null, null, null]);
  const [cropQueue, setCropQueue] = useState([]);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropTargetIndex, setCropTargetIndex] = useState(null);
  const [cropSourceUrl, setCropSourceUrl] = useState("");
  const [cropSourceFile, setCropSourceFile] = useState(null);
  const [cropIsNew, setCropIsNew] = useState(false);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [cropImageSize, setCropImageSize] = useState({ width: 0, height: 0 });
  const [cropBoxSize, setCropBoxSize] = useState({ width: 0, height: 0 });
  const [photoCaptions, setPhotoCaptions] = useState(() => {
    const caps = Array.isArray(initialProfile?.photo_captions)
      ? initialProfile.photo_captions
      : [];
    return [0, 1, 2].map((idx) => String(caps[idx] || ""));
  });
  const [bio, setBio] = useState(initialProfile?.bio ?? "");
  const [relationshipIntent, setRelationshipIntent] = useState(
    initialProfile?.relationship_intent ?? "",
  );
  const [interests, setInterests] = useState(initialProfile?.interests ?? []);
  const [vibeTagQuery, setVibeTagQuery] = useState("");
  const [vibeTagMenuOpen, setVibeTagMenuOpen] = useState(false);
  const [interestGenres, setInterestGenres] = useState(() =>
    sanitizeInterestGenresMap(initialProfile?.interest_genres),
  );
  const [profileAnthem, setProfileAnthem] = useState(
    initialProfile?.profile_anthem ?? "",
  );
  const [profileAnthemArtist, setProfileAnthemArtist] = useState(() => {
    const raw = String(initialProfile?.profile_anthem || "");
    const [first, ...rest] = raw.split(" - ");
    if (!first || !rest.length) return "";
    return rest.join(" - ");
  });
  const [profileAnthemUrl, setProfileAnthemUrl] = useState(() =>
    isLikelyPlayableAudioUrl(initialProfile?.profile_anthem_url)
      ? initialProfile.profile_anthem_url
      : "",
  );
  const [anthemSearchQuery, setAnthemSearchQuery] = useState("");
  const [anthemThumbnail, setAnthemThumbnail] = useState("");
  const [anthemPickerOpen, setAnthemPickerOpen] = useState(false);
  const [anthemResults, setAnthemResults] = useState([]);
  const [anthemSearchLoading, setAnthemSearchLoading] = useState(false);
  const [anthemSearchError, setAnthemSearchError] = useState("");
  const [showAnthemResults, setShowAnthemResults] = useState(false);
  const [anthemAutoPlaySeed, setAnthemAutoPlaySeed] = useState(0);
  const [selfieVerified, setSelfieVerified] = useState(
    Boolean(initialProfile?.selfie_verified),
  );
  const [photosUnlocked, setPhotosUnlocked] = useState(false);
  const [verificationPhoto, setVerificationPhoto] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const [verificationPopup, setVerificationPopup] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraFaceAligned, setCameraFaceAligned] = useState(false);
  const [cameraGuideText, setCameraGuideText] = useState(
    "Center your face inside the circle to capture.",
  );
  const [cameraAutoCaptureCountdown, setCameraAutoCaptureCountdown] =
    useState(0);
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [challengeIndex, setChallengeIndex] = useState(0);
  const [mobileContentScale, setMobileContentScale] = useState(1);
  const contentViewportRef = useRef(null);
  const contentInnerRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const faceModelsPromiseRef = useRef(null);
  const alignmentStableCountRef = useRef(0);
  const autoCaptureLockRef = useRef(false);
  const challengeIndexRef = useRef(0);
  const challengeStableCountRef = useRef(0);
  const lastTurnDirectionRef = useRef(null);
  const anthemSearchAbortRef = useRef(null);
  const anthemBlurTimeoutRef = useRef(null);
  const vibeTagBlurTimeoutRef = useRef(null);
  const citySearchBlurTimeoutRef = useRef(null);
  const citySearchRequestRef = useRef(0);
  const replacedAllPrevRef = useRef(false);
  const requiresVerifPrevRef = useRef(false);
  const cropBoxRef = useRef(null);
  const cropDragRef = useRef({
    dragging: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });
  // Track last-rendered values so the detection loop only calls setState when something
  // actually changed — avoids cascading re-renders at 200ms intervals.
  const guideTextRef = useRef("");
  const faceAlignedRef = useRef(false);

  const age = useMemo(() => Number(ageInput) || "", [ageInput]);
  const initialVerificationPhotos = useMemo(
    () =>
      normalizePhotoList(
        initialProfile?.avatar_url,
        initialProfile?.additional_photo_urls,
      ),
    [initialProfile?.additional_photo_urls, initialProfile?.avatar_url],
  );
  const photoSetSignature = useMemo(
    () => [...photos].sort().join("||"),
    [photos],
  );
  const replacedAllVerificationPhotos = useMemo(
    () =>
      isEditMode &&
      initialVerificationPhotos.length === 3 &&
      photos.length === 3 &&
      photoFiles.slice(0, 3).every(Boolean) &&
      initialVerificationPhotos.every((url) => !photos.includes(url)),
    [initialVerificationPhotos, isEditMode, photoFiles, photos],
  );
  const requiresLiveVerification = useMemo(() => {
    if (!isEditMode) return true;
    if (!initialProfile?.selfie_verified) return true;
    if (replacedAllVerificationPhotos) return true;
    // Re-verify if photos were unlocked for editing and the main photo was removed or replaced
    if (
      photosUnlocked &&
      initialVerificationPhotos.length > 0 &&
      !photos.includes(initialVerificationPhotos[0])
    )
      return true;
    return false;
  }, [
    initialProfile?.selfie_verified,
    isEditMode,
    replacedAllVerificationPhotos,
    photosUnlocked,
    initialVerificationPhotos,
    photos,
  ]);
  const availableVibeTags = useMemo(
    () => [...new Set([...VIBE_TAG_OPTIONS, ...interests])],
    [interests],
  );
  const filteredVibeTagOptions = useMemo(() => {
    const query = vibeTagQuery.trim().toLowerCase();
    return availableVibeTags
      .filter((tag) => !interests.includes(tag))
      .filter((tag) => (!query ? true : tag.toLowerCase().includes(query)))
      .slice(0, 16);
  }, [availableVibeTags, interests, vibeTagQuery]);
  const interestedInDropdownValue = useMemo(
    () => getInterestedInDropdownValue(interestedIn),
    [interestedIn],
  );

  useEffect(() => {
    if (cropModalOpen || cameraOpen) {
      setMobileContentScale(1);
      return undefined;
    }

    let secondPassId = 0;

    const updateMobileScale = () => {
      if (typeof window === "undefined") return;
      const viewport = contentViewportRef.current;
      const inner = contentInnerRef.current;
      if (!viewport || !inner) return;

      const viewportWidth = Math.min(
        window.innerWidth || Number.MAX_SAFE_INTEGER,
        window.visualViewport?.width || Number.MAX_SAFE_INTEGER,
      );
      if (viewportWidth >= 640) {
        setMobileContentScale(1);
        return;
      }

      const availableHeight = viewport.clientHeight;
      const availableWidth = viewport.clientWidth;
      const contentHeight = inner.scrollHeight;
      const contentWidth = inner.scrollWidth;
      if (
        !availableHeight ||
        !availableWidth ||
        !contentHeight ||
        !contentWidth
      )
        return;

      const nextScale = Math.min(
        1,
        availableHeight / contentHeight,
        availableWidth / contentWidth,
      );
      setMobileContentScale(nextScale > 0 ? nextScale : 1);
    };

    const rafId = window.requestAnimationFrame(updateMobileScale);
    secondPassId = window.setTimeout(updateMobileScale, 120);
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateMobileScale)
        : null;
    if (observer && contentInnerRef.current) {
      observer.observe(contentInnerRef.current);
    }
    window.addEventListener("resize", updateMobileScale);
    window.visualViewport?.addEventListener("resize", updateMobileScale);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(secondPassId);
      observer?.disconnect();
      window.removeEventListener("resize", updateMobileScale);
      window.visualViewport?.removeEventListener("resize", updateMobileScale);
    };
  }, [
    anthemPickerOpen,
    cameraOpen,
    cropModalOpen,
    error,
    interests.length,
    photos.length,
    profileAnthemUrl,
    requiresLiveVerification,
    selfieVerified,
    showAnthemResults,
    step,
    verificationLoading,
    verificationPhoto,
  ]);
  useEffect(() => {
    if (!cropModalOpen) return;
    const box = cropBoxRef.current;
    if (!box) return;

    const updateSize = () => {
      const rect = box.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCropBoxSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => updateSize());
      observer.observe(box);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, [cropModalOpen, cropSourceUrl]);

  useEffect(() => {
    if (!cropSourceUrl) return;
    let isActive = true;
    loadImageElement(cropSourceUrl)
      .then((img) => {
        if (!isActive) return;
        setCropImageSize({
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
        });
      })
      .catch(() => {
        if (!isActive) return;
        setCropImageSize({ width: 0, height: 0 });
      });
    return () => {
      isActive = false;
    };
  }, [cropSourceUrl]);

  useEffect(() => {
    if (!cropModalOpen) return;
    setCropOffset((prev) =>
      clampCropOffset(prev, cropBoxSize, cropImageSize, cropZoom),
    );
  }, [cropBoxSize, cropImageSize, cropZoom, cropModalOpen]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (anthemSearchAbortRef.current) {
        anthemSearchAbortRef.current.abort();
        anthemSearchAbortRef.current = null;
      }
      if (anthemBlurTimeoutRef.current) {
        window.clearTimeout(anthemBlurTimeoutRef.current);
        anthemBlurTimeoutRef.current = null;
      }
      if (vibeTagBlurTimeoutRef.current) {
        window.clearTimeout(vibeTagBlurTimeoutRef.current);
        vibeTagBlurTimeoutRef.current = null;
      }
      if (citySearchBlurTimeoutRef.current) {
        window.clearTimeout(citySearchBlurTimeoutRef.current);
        citySearchBlurTimeoutRef.current = null;
      }
    };
  }, []);

  async function handleAnthemSearchSubmit() {
    const query = anthemSearchQuery.trim();
    if (query.length < 2) {
      setAnthemResults([]);
      setAnthemSearchError("Type at least 2 characters to search songs.");
      setShowAnthemResults(true);
      return;
    }
    if (anthemSearchAbortRef.current) {
      anthemSearchAbortRef.current.abort();
    }
    const controller = new AbortController();
    anthemSearchAbortRef.current = controller;
    setAnthemSearchLoading(true);
    setAnthemSearchError("");
    setShowAnthemResults(true);

    try {
      const results = await searchProfileAnthemTracks(query, {
        signal: controller.signal,
        limit: 5,
      });
      if (anthemSearchAbortRef.current !== controller) return;
      setAnthemResults(results);
      if (!results.length) {
        setAnthemSearchError("");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      if (anthemSearchAbortRef.current !== controller) return;
      setAnthemResults([]);
      setAnthemSearchError(
        err?.message || "Could not search iTunes tracks right now.",
      );
    } finally {
      if (anthemSearchAbortRef.current === controller) {
        anthemSearchAbortRef.current = null;
        setAnthemSearchLoading(false);
      }
    }
  }

  useEffect(() => {
    if (!anthemPickerOpen) return undefined;
    const query = anthemSearchQuery.trim();
    if (query.length < 2) return undefined;
    const timeoutId = window.setTimeout(() => {
      handleAnthemSearchSubmit();
    }, 280);
    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anthemPickerOpen, anthemSearchQuery]);

  useEffect(() => {
    if (!citySearchOpen) return undefined;
    const query = citySearchInput.trim();
    if (query.length < CITY_SEARCH_MIN_LENGTH) {
      setCitySearchResults([]);
      setCitySearchLoading(false);
      setCitySearchError("");
      return undefined;
    }

    let cancelled = false;
    const requestId = ++citySearchRequestRef.current;
    setCitySearchLoading(true);
    setCitySearchError("");

    const timeoutId = window.setTimeout(async () => {
      try {
        const cityOptions = await loadGlobalCityOptions();
        if (cancelled || citySearchRequestRef.current !== requestId) return;
        setCitySearchResults(findMatchingCities(cityOptions, query));
      } catch {
        if (cancelled || citySearchRequestRef.current !== requestId) return;
        setCitySearchResults([]);
        setCitySearchError(
          "Could not load city suggestions right now. Please try again.",
        );
      } finally {
        if (cancelled || citySearchRequestRef.current !== requestId) return;
        setCitySearchLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [citySearchInput, citySearchOpen]);

  function handleInterestedInSelectionChange(value) {
    const nextValue = String(value || "");
    if (!nextValue) {
      setInterestedIn([]);
      setInterestedInCustom("");
      return;
    }
    if (nextValue === "Custom") {
      setInterestedIn(["Custom"]);
      return;
    }
    setInterestedIn([nextValue]);
    setInterestedInCustom("");
  }

  function toggleVibeTag(tag) {
    setInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((item) => item !== tag);
      if (prev.length >= 5) return prev;
      return [...prev, tag];
    });
  }

  function handleVibeTagInputFocus() {
    setVibeTagMenuOpen(true);
    if (vibeTagBlurTimeoutRef.current) {
      window.clearTimeout(vibeTagBlurTimeoutRef.current);
      vibeTagBlurTimeoutRef.current = null;
    }
  }

  function handleVibeTagInputBlur() {
    vibeTagBlurTimeoutRef.current = window.setTimeout(() => {
      setVibeTagMenuOpen(false);
      vibeTagBlurTimeoutRef.current = null;
    }, 120);
  }

  function handleVibeTagSelect(tag) {
    toggleVibeTag(tag);
    setVibeTagQuery("");
    setVibeTagMenuOpen(true);
  }

  function handleCitySearchInputFocus() {
    setCitySearchOpen(true);
    if (citySearchBlurTimeoutRef.current) {
      window.clearTimeout(citySearchBlurTimeoutRef.current);
      citySearchBlurTimeoutRef.current = null;
    }
  }

  function handleCitySearchInputBlur() {
    citySearchBlurTimeoutRef.current = window.setTimeout(() => {
      setCitySearchOpen(false);
      citySearchBlurTimeoutRef.current = null;
    }, 120);
  }

  function handleCitySearchInputChange(value) {
    const nextValue = String(value || "").slice(0, 120);
    setCitySearchInput(nextValue);
    setCitySearchOpen(true);
    setCitySearchError("");
    if (nextValue.trim().toLowerCase() !== cityRegion.trim().toLowerCase()) {
      setCityRegion("");
    }
  }

  function handleCityOptionSelect(option) {
    const nextLabel = String(option?.label || "").trim();
    if (!nextLabel) return;
    setCitySearchInput(nextLabel);
    setCityRegion(nextLabel);
    setCitySearchOpen(false);
    setCitySearchError("");
  }

  function handleCancel() {
    if (onClose) {
      onClose();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    if (typeof window !== "undefined") window.location.assign("/");
  }

  function getInterestedInValues() {
    if (!interestedIn.includes("Custom")) return interestedIn;
    return [
      ...interestedIn.filter((item) => item !== "Custom"),
      ...splitListInput(interestedInCustom),
    ];
  }

  function handleAnthemInputChange(value) {
    const next = value.slice(0, 140);
    setAnthemSearchQuery(next);
    setAnthemSearchError("");
    if (!anthemPickerOpen) setAnthemPickerOpen(true);

    if (!next.trim()) {
      setAnthemResults([]);
      setShowAnthemResults(false);
    }
  }

  function handleAnthemInputFocus() {
    if (anthemBlurTimeoutRef.current) {
      window.clearTimeout(anthemBlurTimeoutRef.current);
      anthemBlurTimeoutRef.current = null;
    }
  }

  function handleAnthemInputBlur() {
    anthemBlurTimeoutRef.current = window.setTimeout(() => {
      setShowAnthemResults(false);
      anthemBlurTimeoutRef.current = null;
    }, 120);
  }

  function handleSelectAnthemTrack(track) {
    const title = String(track?.title || "").trim();
    const artist = String(track?.artist || "").trim();
    const previewUrl = String(track?.previewUrl || "").trim();
    const thumbnail = String(track?.thumbnail || track?.artwork || "").trim();

    if (!title || !isLikelyPlayableAudioUrl(previewUrl)) {
      setAnthemSearchError(
        "This track preview is unavailable. Try another result.",
      );
      return;
    }

    setProfileAnthem(title.slice(0, 140));
    setProfileAnthemArtist(artist.slice(0, 120));
    setProfileAnthemUrl(previewUrl);
    setAnthemThumbnail(thumbnail);
    setAnthemSearchQuery("");
    setAnthemResults([]);
    setAnthemSearchError("");
    setShowAnthemResults(false);
    setAnthemPickerOpen(false);
    setAnthemAutoPlaySeed(Date.now());
  }

  function handleOpenAnthemPicker() {
    setAnthemPickerOpen(true);
    setAnthemSearchQuery(profileAnthem || "");
    setShowAnthemResults(Boolean(anthemResults.length));
    setAnthemSearchError("");
  }

  function handleCloseAnthemPicker() {
    if (anthemSearchAbortRef.current) {
      anthemSearchAbortRef.current.abort();
      anthemSearchAbortRef.current = null;
    }
    setAnthemPickerOpen(false);
    setAnthemSearchQuery("");
    setShowAnthemResults(false);
    setAnthemSearchLoading(false);
    setAnthemSearchError("");
  }

  function handleRemoveProfileAnthem() {
    if (anthemSearchAbortRef.current) {
      anthemSearchAbortRef.current.abort();
      anthemSearchAbortRef.current = null;
    }
    setProfileAnthem("");
    setProfileAnthemArtist("");
    setProfileAnthemUrl("");
    setAnthemThumbnail("");
    setAnthemSearchQuery("");
    setAnthemResults([]);
    setAnthemSearchError("");
    setAnthemSearchLoading(false);
    setShowAnthemResults(false);
    setAnthemPickerOpen(false);
    setAnthemAutoPlaySeed(0);
  }

  function validateStep(currentStep) {
    if (currentStep === 0) {
      if (!displayName.trim()) return "Name is required.";
      if (!age || Number(age) < 18) return "You must be 18 or older.";
      if (!gender) return "Please select your gender.";
      if (getInterestedInValues().length === 0)
        return "Choose who you are interested in.";
      if (!cityRegion.trim())
        return "Please pick your city from suggestions (City, Country).";
      if (!bio.trim()) return "Short bio is required.";
    }
    if (currentStep === 1) {
      if (photos.length < 1) return "Please upload at least 1 photo.";
      if (verificationLoading)
        return "Please wait while we verify your live selfie.";
      if (requiresLiveVerification) {
        if (!verificationPhoto)
          return "Please capture a live verification selfie.";
        if (!selfieVerified)
          return (
            verificationStatus ||
            "Please verify that your live selfie matches your uploaded photo."
          );
      }
    }
    if (currentStep === 2) {
      if (!relationshipIntent) return "Choose your relationship intent.";
      if (interests.length < 3) return "Select at least 3 vibe tags.";
    }
    return "";
  }

  function handleNext() {
    const nextError = validateStep(step);
    if (nextError) {
      setError(nextError);
      return;
    }
    setError("");
    setStep((current) => current + 1);
  }

  async function handleFinish() {
    const nextError = validateStep(step);
    if (nextError) {
      setError(nextError);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("displayName", displayName.trim());
      formData.append("age", String(Number(age) || ""));
      const originalDob = initialProfile?.date_of_birth;
      const dob = originalDob && calculateAgeFromDob(originalDob) === age
        ? originalDob.slice(0, 10) : deriveDobFromAge(ageInput);
      formData.append("dateOfBirth", dob || "");
      formData.append("gender", gender);
      formData.append("interestedIn", JSON.stringify(getInterestedInValues()));
      formData.append("cityRegion", cityRegion.trim());
      formData.append("quest", currentQuest.trim());
      const mainPhoto = photos[0];
      const mainPhotoUrl =
        typeof mainPhoto === "string" ? mainPhoto : (mainPhoto?.url ?? "");
      formData.append("avatarUrl", mainPhotoUrl);
      formData.append("bio", bio.trim());
      formData.append("relationshipIntent", relationshipIntent || "");
      formData.append("vibeTags", JSON.stringify(interests));
      formData.append("interestGenres", JSON.stringify(interestGenres));
      const anthemLabel = profileAnthemArtist
        ? `${profileAnthem.trim()} - ${profileAnthemArtist.trim()}`
        : profileAnthem.trim();
      formData.append("anthem", anthemLabel || profileAnthemUrl.trim());
      formData.append("anthemUrl", profileAnthemUrl || "");
      formData.append("anthemVideoId", "");
      formData.append("photoCaptions", JSON.stringify(["", "", ""]));
      const nextSelfieVerified = requiresLiveVerification
        ? Boolean(selfieVerified)
        : Boolean(initialProfile?.selfie_verified || selfieVerified);
      formData.append("selfieVerified", String(nextSelfieVerified));
      formData.append("communityRulesAccepted", "true");
      formData.append("personality", initialProfile?.personality || "Ambivert");
      formData.append("existingCustomAvatarUrl", "");

      const existingPhotoMap = {};
      const photoFileSlots = [];

      photoFiles.forEach((file, index) => {
        if (file) {
          formData.append(
            "photos",
            file,
            file.name || `profile-photo-${Date.now()}.jpg`,
          );
          photoFileSlots.push(index);
          return;
        }
        const url = photos[index];
        // Only persist real https:// Cloudinary (or other CDN) URLs.
        // data: and blob: are session-scoped and must never reach the database.
        if (typeof url === "string" && /^https:\/\/.{4,}/i.test(url)) {
          existingPhotoMap[index] = url;
        }
      });

      formData.append("existingPhotoMap", JSON.stringify(existingPhotoMap));
      formData.append("photoFileSlots", JSON.stringify(photoFileSlots));

      const result = await upsertMyPublicProfileFormData(formData);
      onComplete?.(result.profile ?? result);
    } catch (err) {
      const message = String(err?.message || "");
      let friendlyError = err.message || "Something went wrong. Please try again.";
      if (/entity too large|payload too large/i.test(message)) {
        friendlyError = "Your photos are still too large. Please use clearer but smaller images and try again.";
      } else if (/cloudinary.*not configured|add cloudinary/i.test(message)) {
        friendlyError = "Photo uploads are not available right now. Please try again later or contact support.";
      }
      setError(friendlyError);
    } finally {
      setLoading(false);
    }
  }

  function openCropModal(entry) {
    setCropTargetIndex(entry.slotIndex);
    setCropSourceUrl(entry.url);
    setCropSourceFile(entry.file || null);
    setCropIsNew(Boolean(entry.isNew));
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
    setCropModalOpen(true);
  }

  function continueCropQueue() {
    setCropQueue((prev) => {
      if (!prev.length) return [];
      const [nextEntry, ...rest] = prev;
      if (nextEntry) openCropModal(nextEntry);
      return rest;
    });
  }

  function closeCropModal() {
    setCropModalOpen(false);
    setCropTargetIndex(null);
    setCropSourceUrl("");
    setCropSourceFile(null);
    setCropIsNew(false);
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
    continueCropQueue();
  }

  function enqueueCropEntries(entries) {
    setCropQueue((prev) => {
      const next = [...prev, ...entries];
      if (!cropModalOpen && !cropSourceUrl && next.length) {
        const [first, ...rest] = next;
        if (first) openCropModal(first);
        return rest;
      }
      return next;
    });
  }

  function handleCropPointerDown(event) {
    if (!cropModalOpen) return;
    cropDragRef.current = {
      dragging: true,
      startX: event.clientX,
      startY: event.clientY,
      baseX: cropOffset.x,
      baseY: cropOffset.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleCropPointerMove(event) {
    if (!cropDragRef.current.dragging) return;
    const deltaX = event.clientX - cropDragRef.current.startX;
    const deltaY = event.clientY - cropDragRef.current.startY;
    const nextOffset = {
      x: cropDragRef.current.baseX + deltaX,
      y: cropDragRef.current.baseY + deltaY,
    };
    setCropOffset(
      clampCropOffset(nextOffset, cropBoxSize, cropImageSize, cropZoom),
    );
  }

  function handleCropPointerUp(event) {
    cropDragRef.current.dragging = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleCropZoomChange(value) {
    const nextZoom = clampValue(Number(value), 1, 3);
    setCropZoom(nextZoom);
    setCropOffset((prev) =>
      clampCropOffset(prev, cropBoxSize, cropImageSize, nextZoom),
    );
  }

  async function handleCropApply() {
    if (!cropSourceUrl || cropTargetIndex === null) {
      closeCropModal();
      return;
    }
    try {
      const image = await loadImageElement(cropSourceUrl);
      const dataUrl = buildCroppedDataUrl(
        image,
        cropBoxSize,
        cropOffset,
        cropZoom,
      );
      const fileName =
        cropSourceFile?.name || `profile-photo-${Date.now()}.jpg`;
      const croppedFile = dataUrlToFile(dataUrl, fileName);
      setPhotos((prev) => {
        const next = [...prev];
        if (cropTargetIndex >= next.length) next.push(dataUrl);
        else next[cropTargetIndex] = dataUrl;
        return next.slice(0, 3);
      });
      setPhotoFiles((prev) => {
        const next = [...prev];
        if (cropTargetIndex >= next.length) next.push(croppedFile);
        else next[cropTargetIndex] = croppedFile;
        return next.slice(0, 3);
      });
      setPhotoCaptions((prev) => {
        const next = [...prev];
        if (typeof next[cropTargetIndex] !== "string")
          next[cropTargetIndex] = "";
        return next.slice(0, 3);
      });
      setError("");
    } catch (err) {
      setError(err?.message || "Could not crop that photo.");
    } finally {
      closeCropModal();
    }
  }

  function handleCropSkip() {
    if (cropIsNew && cropSourceUrl && cropTargetIndex !== null) {
      setPhotos((prev) => {
        const next = [...prev];
        if (cropTargetIndex >= next.length) next.push(cropSourceUrl);
        else next[cropTargetIndex] = cropSourceUrl;
        return next.slice(0, 3);
      });
      setPhotoFiles((prev) => {
        const next = [...prev];
        if (cropTargetIndex >= next.length) next.push(cropSourceFile);
        else next[cropTargetIndex] = cropSourceFile;
        return next.slice(0, 3);
      });
      setPhotoCaptions((prev) => {
        const next = [...prev];
        if (typeof next[cropTargetIndex] !== "string")
          next[cropTargetIndex] = "";
        return next.slice(0, 3);
      });
    }
    closeCropModal();
  }

  function openCropForSlot(slot) {
    const url = photos[slot];
    if (!url) return;
    openCropModal({
      slotIndex: slot,
      url,
      file: photoFiles[slot] || null,
      isNew: false,
    });
  }

  const cropReady = cropBoxSize.width > 0 && cropImageSize.width > 0;
  const cropBaseScale = cropReady
    ? getBaseScale(cropBoxSize, cropImageSize)
    : 1;
  const cropTransform = cropReady
    ? `translate(-50%, -50%) translate(${cropOffset.x}px, ${cropOffset.y}px)`
    : "translate(-50%, -50%)";

  async function handlePrimaryPhotoChange(event) {
    const files = Array.from(event.target.files ?? []).slice(
      0,
      3 - photos.length,
    );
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
      const startIndex = photos.length;
      const entries = files.map((file, index) => ({
        file,
        url: urls[index],
        slotIndex: startIndex + index,
        isNew: true,
      }));
      enqueueCropEntries(entries);
      setError("");
    } catch (err) {
      setError(err.message || "Could not load those photos.");
    } finally {
      event.target.value = "";
    }
  }

  async function openCamera() {
    if (photos.length < 1) {
      setCameraError(
        "Upload a profile photo first to enable live verification.",
      );
      return;
    }
    setCameraError("");
    setError("");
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
      setCameraError(
        "Face detection models failed to load. Please check your internet connection and try again.",
      );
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
        stream = await navigator.mediaDevices.getUserMedia({
          video: CAMERA_VIDEO_CONSTRAINTS,
          audio: false,
        });
      } catch (constraintErr) {
        const n = constraintErr?.name || "";
        if (
          n === "OverconstrainedError" ||
          n === "ConstraintNotSatisfiedError"
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { ideal: 30, max: 30 },
            },
            audio: false,
          });
        } else {
          throw constraintErr;
        }
      }
      streamRef.current = stream;
      // NOTE: do NOT assign srcObject here — the <video> element is inside {cameraOpen && ...}
      // and hasn't rendered yet. The useEffect below handles it after the re-render.
      setCameraOpen(true);
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCameraError(
          "Camera access was blocked. Please allow camera permissions in your browser settings and try again.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraError(
          "No camera found. Please connect a camera and try again.",
        );
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        setCameraError(
          "Camera is in use by another application. Please close other apps using the camera and try again.",
        );
      } else {
        setCameraError(
          "Could not start the camera. Please check permissions and try again.",
        );
      }
    }
  }

  async function ensureFaceApiModelsLoaded() {
    if (!faceModelsPromiseRef.current) {
      faceModelsPromiseRef.current = Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(FACE_API_MODEL_URL),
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
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera is not ready yet.");
      return;
    }
    if (
      !cameraFaceAligned &&
      challengeIndexRef.current < LIVENESS_CHALLENGES.length
    ) {
      setCameraError("Complete all the face checks to capture your selfie.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const maxSide = 960;
    const scale = Math.min(1, maxSide / canvas.width, maxSide / canvas.height);
    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = Math.max(1, Math.round(canvas.width * scale));
    outputCanvas.height = Math.max(1, Math.round(canvas.height * scale));
    const outputContext = outputCanvas.getContext("2d");
    if (!outputContext) {
      setCameraError("Could not process your selfie.");
      return;
    }
    outputContext.drawImage(
      canvas,
      0,
      0,
      outputCanvas.width,
      outputCanvas.height,
    );
    const snapshot = outputCanvas.toDataURL("image/jpeg", 0.8);
    setVerificationPhoto(snapshot);
    setSelfieVerified(false);
    setVerificationStatus("");
    setVerificationResult(null);
    // Let the verification effect own the loading state so early validation
    // exits (e.g. no main photo) cannot leave "Analyzing..." stuck on.
    setVerificationLoading(false);
    setCameraError("");
    closeCamera();
  }

  function removePhoto(index) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
    setPhotoFiles((prev) => {
      const next = prev.filter((_, i) => i !== index);
      while (next.length < 3) next.push(null);
      return next.slice(0, 3);
    });
    setPhotoCaptions((prev) => {
      const next = prev.filter((_, i) => i !== index);
      while (next.length < 3) next.push("");
      return next.slice(0, 3);
    });
  }

  function movePhotoToFront(index) {
    setPhotos((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const selected = prev[index];
      const remaining = prev.filter((_, i) => i !== index);
      return [selected, ...remaining];
    });
    setPhotoFiles((prev) => {
      if (index <= 0 || index >= prev.length) return prev;
      const selected = prev[index];
      const remaining = prev.filter((_, i) => i !== index);
      return [selected, ...remaining];
    });
    setPhotoCaptions((prev) => {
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
          setGuideText("Camera is taking too long to start. Try refreshing.");
          return; // stop looping — camera never became ready
        }
        timeoutId = window.setTimeout(detectFaceAlignment, 150);
        return;
      }
      readyStateRetries = 0;

      try {
        await new Promise((resolve) =>
          window.requestAnimationFrame(resolve),
        );
        if (cancelled) return;

        const detectionOptions = new faceapi.TinyFaceDetectorOptions({
          inputSize: 224,
          scoreThreshold: 0.45,
        });
        const detection = await faceapi
          .detectSingleFace(video, detectionOptions)
          .withFaceLandmarks();
        if (cancelled) return;

        if (!detection?.detection?.box) {
          challengeStableCountRef.current = 0;
          setAligned(false);
          const ci = challengeIndexRef.current;
          setGuideText(
            ci < LIVENESS_CHALLENGES.length
              ? LIVENESS_CHALLENGES[ci].hint
              : "Hold still...",
          );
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
        const isSmUp =
          typeof window !== "undefined" && (window.innerWidth || 0) >= 640;
        const ovalWidth = videoWidth * (isSmUp ? 0.74 : 0.86);
        const ovalHeight = videoHeight * (isSmUp ? 0.86 : 0.9);
        const ovalRadiusX = ovalWidth / 2;
        const ovalRadiusY = ovalHeight / 2;
        const centerScale = isSmUp ? 0.72 : 0.76;
        const normalizedDist =
          (faceCenterX - ovalCenterX) ** 2 / (ovalRadiusX * centerScale) ** 2 +
          (faceCenterY - ovalCenterY) ** 2 / (ovalRadiusY * centerScale) ** 2;
        const faceWidthCoverage = width / ovalWidth;
        const faceHeightCoverage = height / ovalHeight;
        const minFaceWidthCoverage = isSmUp ? 0.2 : 0.18;
        const minFaceHeightCoverage = isSmUp ? 0.2 : 0.18;
        const maxFaceCoverage = 1.12;
        const aligned =
          normalizedDist <= 1 &&
          faceWidthCoverage >= minFaceWidthCoverage &&
          faceWidthCoverage <= maxFaceCoverage &&
          faceHeightCoverage >= minFaceHeightCoverage &&
          faceHeightCoverage <= maxFaceCoverage;

        const noseRatio = getNoseTurnRatio(landmarks);

        if (ci >= LIVENESS_CHALLENGES.length) {
          const headCentered =
            aligned &&
            noseRatio >= HEAD_CENTER_MIN &&
            noseRatio <= HEAD_CENTER_MAX;
          setAligned(headCentered);
          if (headCentered) {
            challengeStableCountRef.current += 1;
            if (
              challengeStableCountRef.current >= 3 &&
              !autoCaptureLockRef.current
            ) {
              autoCaptureLockRef.current = true;
              setGuideText("Capturing now...");
              captureVerificationPhoto();
            } else {
              setGuideText("Hold still...");
            }
          } else {
            challengeStableCountRef.current = 0;
            setGuideText("Look straight at the camera");
          }
          return;
        }

        setAligned(aligned);

        const challenge = LIVENESS_CHALLENGES[ci];
        if (challenge.id === "center") {
          if (aligned) {
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 3) {
              challengeIndexRef.current = ci + 1;
              setChallengeIndex(ci + 1);
              challengeStableCountRef.current = 0;
            } else {
              setGuideText("Hold still...");
            }
          } else {
            challengeStableCountRef.current = 0;
            if (
              faceWidthCoverage < minFaceWidthCoverage ||
              faceHeightCoverage < minFaceHeightCoverage
            )
              setGuideText("Move closer to the camera");
            else if (
              faceWidthCoverage > maxFaceCoverage ||
              faceHeightCoverage > maxFaceCoverage
            )
              setGuideText("Move back slightly");
            else setGuideText(challenge.hint);
          }
        } else if (challenge.id === "turn_left") {
          const isTurned =
            noseRatio < HEAD_TURN_THRESHOLD ||
            noseRatio > 1 - HEAD_TURN_THRESHOLD;
          if (isTurned) {
            lastTurnDirectionRef.current =
              noseRatio < HEAD_TURN_THRESHOLD ? "low" : "high";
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
        } else if (challenge.id === "turn_right") {
          const lastDir = lastTurnDirectionRef.current;
          const needLow = lastDir === "high";
          const turnsOpposite =
            (needLow && noseRatio < HEAD_TURN_THRESHOLD) ||
            (!needLow && noseRatio > 1 - HEAD_TURN_THRESHOLD);
          const isTurned =
            noseRatio < HEAD_TURN_THRESHOLD ||
            noseRatio > 1 - HEAD_TURN_THRESHOLD;
          if (turnsOpposite || (isTurned && lastDir === null)) {
            challengeStableCountRef.current += 1;
            if (challengeStableCountRef.current >= 2) {
              challengeIndexRef.current = LIVENESS_CHALLENGES.length;
              setChallengeIndex(LIVENESS_CHALLENGES.length);
              challengeStableCountRef.current = 0;
              setGuideText("Look straight at the camera");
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
          setGuideText("Looking for your face...");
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
      const prevKeys = Object.keys(prev).sort().join("||");
      const nextKeys = Object.keys(next).sort().join("||");
      return prevKeys === nextKeys ? prev : next;
    });
  }, [interests]);

  useEffect(() => {
    if (replacedAllVerificationPhotos && !replacedAllPrevRef.current) {
      setSelfieVerified(false);
      setVerificationPhoto("");
      setVerificationResult(null);
      setVerificationPopup(null);
      setVerificationStatus(
        "All 3 verification photos changed. Please complete a fresh live selfie check.",
      );
    } else if (requiresLiveVerification && !requiresVerifPrevRef.current) {
      // Main photo removed or changed — also requires fresh verification
      setSelfieVerified(false);
      setVerificationPhoto("");
      setVerificationResult(null);
      setVerificationPopup(null);
      setVerificationStatus(
        "Main photo changed. Please complete a fresh live selfie check.",
      );
    }
    replacedAllPrevRef.current = replacedAllVerificationPhotos;
    requiresVerifPrevRef.current = requiresLiveVerification;

    if (!requiresLiveVerification && !verificationPhoto) {
      setSelfieVerified(Boolean(initialProfile?.selfie_verified));
      setVerificationStatus("");
    }
  }, [
    initialProfile?.selfie_verified,
    replacedAllVerificationPhotos,
    requiresLiveVerification,
    verificationPhoto,
  ]);

  useEffect(() => {
    let cancelled = false;

    async function runVerification() {
      if (!requiresLiveVerification) {
        setVerificationLoading(false);
        return;
      }
      if (!verificationPhoto) {
        setVerificationLoading(false);
        return;
      }
      if (!photos[0]) {
        setSelfieVerified(false);
        setVerificationStatus(
          "Upload your main profile photo first, then capture a live selfie.",
        );
        setVerificationLoading(false);
        return;
      }
      const verificationReferencePhotos = replacedAllVerificationPhotos
        ? photos.filter((_, index) => Boolean(photoFiles[index])).slice(0, 3)
        : photos;
      if (!verificationReferencePhotos.length) {
        setSelfieVerified(false);
        setVerificationStatus(
          "Add profile photos before starting verification.",
        );
        setVerificationLoading(false);
        return;
      }
      setVerificationLoading(true);
      setVerificationStatus("");
      setVerificationPopup(null);
      setVerificationResult(null);
      setCameraError("");
      try {
        await ensureFaceApiModelsLoaded();
        const options = new faceapi.SsdMobilenetv1Options({
          minConfidence: 0.5,
        });
        const [selfieImg, ...refImgs] = await Promise.all([
          loadImageElement(verificationPhoto),
          ...verificationReferencePhotos.map(loadImageElement),
        ]);
        const [liveFace, ...refFaces] = await Promise.all([
          faceapi
            .detectSingleFace(selfieImg, options)
            .withFaceLandmarks()
            .withFaceDescriptor(),
          ...refImgs.map((img) =>
            faceapi
              .detectSingleFace(img, options)
              .withFaceLandmarks()
              .withFaceDescriptor(),
          ),
        ]);
        if (!liveFace)
          throw new Error(
            "No clear face detected in your selfie. Please retake it.",
          );
        const validRefs = refFaces.filter(Boolean);
        if (!validRefs.length)
          throw new Error("No face detected in your profile photo.");

        const selfieDescriptor = Array.from(liveFace.descriptor);
        const refDescriptors = validRefs.map((f) => Array.from(f.descriptor));
        const result = await verifySelfieForProfile(
          selfieDescriptor,
          refDescriptors,
        );

        if (cancelled) return;
        setSelfieVerified(result.matched);
        setVerificationResult(result);
        const nextStatus = result.matched
          ? "Identity confirmed. Real person verified."
          : "Verification failed. Please use a clear, well-lit selfie that matches your main photo.";
        setVerificationStatus(nextStatus);
        setVerificationPopup({
          tone: result.matched ? "success" : "error",
          title: result.matched ? "Identity Confirmed" : "Verification Failed",
          message: nextStatus,
        });
      } catch (err) {
        if (cancelled) return;
        const nextMessage = err.message || "Could not verify your selfie yet.";
        setSelfieVerified(false);
        setVerificationStatus(nextMessage);
        setVerificationPopup({
          tone: "error",
          title: "Verification Failed",
          message: nextMessage,
        });
      } finally {
        if (!cancelled) setVerificationLoading(false);
      }
    }

    runVerification();
    return () => {
      cancelled = true;
    };
  }, [
    replacedAllVerificationPhotos,
    requiresLiveVerification,
    verificationPhoto,
  ]);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden bg-[#3B82F6] p-0 sm:p-5">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        className="relative flex h-[100dvh] w-full max-w-3xl flex-col overflow-hidden border-4 border-black bg-[#FFF9E6] shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] sm:h-[min(92dvh,900px)]">
        <button
          type="button"
          onClick={handleCancel}
          aria-label="Cancel profile setup"
          className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center border-4 border-black bg-white font-pixel text-[9px] font-black text-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#FFD12B] sm:right-3 sm:top-3 sm:h-9 sm:w-9 sm:text-[10px] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
          X
        </button>

        {/* Header */}
        <div className="shrink-0 border-b-4 border-black bg-[#FFF9E6] px-3 py-2 sm:px-5 sm:py-4">
          <div className="mb-1.5 flex items-center justify-between sm:mb-3">
            <div className="flex items-center gap-1.5">
              {STEPS.map((_, i) => (
                <div
                  key={i}
                  className={`border-2 flex items-center justify-center transition-all duration-300 ${
                    i < step
                      ? "h-4 w-4 border-black bg-[#10b981] sm:h-5 sm:w-5"
                      : i === step
                        ? "h-5 w-5 border-black bg-[#FFD12B] sm:h-6 sm:w-6"
                        : "h-3.5 w-3.5 border-black/25 bg-white sm:h-4 sm:w-4"
                  }`}>
                  {i < step && (
                    <Check
                      size={9}
                      strokeWidth={3}
                      className="text-ink"
                    />
                  )}
                  {i === step && <div className="w-2 h-2 bg-ink" />}
                </div>
              ))}
            </div>
            <span className="font-pixel text-[8px] uppercase tracking-widest text-black/50">
              {step + 1} / {STEPS.length}
            </span>
          </div>
          <h2 className="pr-8 font-pixel text-[10px] leading-snug text-black sm:pr-0 sm:text-base">
            {STEPS[step]}
          </h2>
          <div className="mt-1.5 h-1.5 overflow-hidden border-2 border-black bg-white sm:mt-2.5 sm:h-2">
            <motion.div
              className="h-full bg-[#FFD12B]"
              animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
        </div>

        {/* Scrollable content */}
        {/* willChange:transform promotes this div to its own GPU compositing layer so the
            browser's compositor thread can process scroll events independently of the JS
            main thread — which is busy running faceapi ML inference every 200ms. */}
        <div
          ref={contentViewportRef}
          className={`flex-1 min-h-0 px-2 py-2 sm:px-6 sm:py-4 ${cropModalOpen || cameraOpen ? "overflow-hidden" : "overflow-hidden sm:overflow-y-auto"}`}
          style={{ willChange: "transform" }}>
          <div
            ref={contentInnerRef}
            style={{
              transform:
                mobileContentScale === 1
                  ? undefined
                  : `scale(${mobileContentScale})`,
              transformOrigin: "top center",
            }}>
            <AnimatePresence mode="wait">
              {/* Step 0 - The Basics */}
              {step === 0 && (
                <motion.div
                  key="step0"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.18 }}>
                  <div className="grid gap-2.5 sm:gap-4">
                    <p className="font-sans text-[10px] leading-tight text-ink/60 sm:text-xs">
                      Tell people a little about yourself.
                    </p>

                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      <div>
                        <PixelLabel>Display Name *</PixelLabel>
                        <PixelInput
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your display name"
                          maxLength={40}
                          autoFocus
                          className={`${RETRO_FIELD_CLASS} rounded-none`}
                        />
                      </div>
                      <div>
                        <PixelLabel>Age *</PixelLabel>
                        <PixelInput
                          type="number"
                          min={18}
                          max={99}
                          value={ageInput}
                          onChange={(e) =>
                            setAgeInput(
                              e.target.value.replace(/[^\d]/g, "").slice(0, 2),
                            )
                          }
                          placeholder="18"
                          className={`${RETRO_FIELD_CLASS} rounded-none`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      <div>
                        <PixelLabel>Gender *</PixelLabel>
                        <PixelSelectField
                          value={gender}
                          onChange={setGender}
                          options={GENDER_OPTIONS}
                        />
                      </div>

                      <div>
                        <PixelLabel>Interested In *</PixelLabel>
                        <PixelSelectField
                          value={interestedInDropdownValue}
                          onChange={handleInterestedInSelectionChange}
                          options={INTERESTED_IN_OPTIONS}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                      <div>
                        <PixelLabel>City / Region *</PixelLabel>
                        <div className="relative">
                          <PixelInput
                            value={citySearchInput}
                            onChange={(e) =>
                              handleCitySearchInputChange(e.target.value)
                            }
                            onFocus={handleCitySearchInputFocus}
                            onBlur={handleCitySearchInputBlur}
                            placeholder="Type your city (e.g., Delhi, India)"
                            maxLength={120}
                            className={`${RETRO_FIELD_CLASS} rounded-none`}
                          />
                          {citySearchOpen &&
                            citySearchInput.trim().length >=
                              CITY_SEARCH_MIN_LENGTH && (
                              <div className="absolute z-10 mt-2 max-h-56 w-full overflow-y-auto border-4 border-black bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                                {citySearchLoading && (
                                  <p className="px-3 py-2 font-sans text-xs text-ink/60">
                                    Searching cities...
                                  </p>
                                )}
                                {!citySearchLoading && citySearchError && (
                                  <p className="px-3 py-2 font-sans text-xs text-alert">
                                    {citySearchError}
                                  </p>
                                )}
                                {!citySearchLoading &&
                                  !citySearchError &&
                                  citySearchResults.length === 0 && (
                                    <p className="px-3 py-2 font-sans text-xs text-ink/60">
                                      No matches found. Try a nearby major city.
                                    </p>
                                  )}
                                {!citySearchLoading &&
                                  !citySearchError &&
                                  citySearchResults.map((option) => (
                                    <button
                                      key={option.label}
                                      type="button"
                                      onMouseDown={(event) =>
                                        event.preventDefault()
                                      }
                                      onClick={() =>
                                        handleCityOptionSelect(option)
                                      }
                                      className="flex w-full items-center justify-between border-b-2 border-black/10 px-3 py-2 text-left transition-colors hover:bg-[#fff3c4] last:border-b-0">
                                      <span className="font-sans text-xs text-black">
                                        {option.label}
                                      </span>
                                    </button>
                                  ))}
                              </div>
                            )}
                        </div>
                        <p className="mt-1 hidden font-sans text-[11px] text-ink/55 sm:block">
                          Select a city and country to avoid duplicate city
                          names.
                        </p>
                      </div>

                      <div>
                        <PixelLabel>What are you looking for?</PixelLabel>
                        <PixelInput
                          value={currentQuest}
                          onChange={(e) => setCurrentQuest(e.target.value)}
                          placeholder="e.g., Long-term relationship, new friends, casual dating, networking"
                          maxLength={120}
                          className={`${RETRO_FIELD_CLASS} rounded-none`}
                        />
                        <p className="mt-1 hidden font-sans text-[11px] text-ink/55 sm:block">
                          Share your current focus so people know your intent.
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <div>
                          <PixelLabel className="mb-1">Short Bio *</PixelLabel>
                          <p className="hidden font-sans text-[11px] text-ink/55 sm:block">
                            Max 3 lines. Keep it real.
                          </p>
                        </div>
                        <span className="font-sans text-[10px] text-ink/35">
                          {bio.length}/120
                        </span>
                      </div>
                      <PixelTextarea
                        value={bio}
                        onChange={(e) => setBio(e.target.value.slice(0, 120))}
                        placeholder="Tell people your vibe in 3 lines."
                        maxLength={120}
                        rows={2}
                        className="rounded-none border-4 border-black bg-white px-2 py-1.5 text-[11px] shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] sm:px-4 sm:py-3 sm:text-sm sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]"
                      />
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Step 1 - Your Look & Verification */}
              {step === 1 && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.18 }}>
                  <div className="grid gap-2.5 sm:gap-4">
                    {/* 3-photo grid with captions */}
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <PixelLabel>
                          Profile Photos *{" "}
                          <span className="font-sans text-[10px] font-normal normal-case text-ink/40">
                            ({photos.length}/3)
                          </span>
                        </PixelLabel>
                        <div className="flex items-center gap-2">
                          {isEditMode && selfieVerified && !photosUnlocked && (
                            <button
                              type="button"
                              onClick={() => setPhotosUnlocked(true)}
                              className="flex cursor-pointer items-center gap-1.5 border-4 border-black bg-white px-2.5 py-1 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#fff3c4]">
                              <ImagePlus size={11} />
                              <span className="font-pixel text-[7px] uppercase">
                                Edit Photos
                              </span>
                            </button>
                          )}
                          {(!selfieVerified || photosUnlocked) &&
                            photos.length < 3 && (
                              <label className="flex cursor-pointer items-center gap-1.5 border-4 border-black bg-white px-2.5 py-1 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#fff3c4]">
                                <ImagePlus size={11} />
                                <span className="font-pixel text-[7px] uppercase">
                                  Add photo
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="hidden"
                                  onChange={handlePrimaryPhotoChange}
                                />
                              </label>
                            )}
                        </div>
                      </div>
                      <p className="mb-2 hidden font-sans text-[11px] text-ink/70 sm:block">
                        These photos are used for face verification. Please make
                        sure your face is clearly visible.
                      </p>

                      <div className="profile-photo-grid grid grid-cols-3 gap-1.5 sm:gap-3">
                        {[0, 1, 2].map((slot) => {
                          const photo = photos[slot];
                          const photosLocked =
                            selfieVerified && !photosUnlocked;
                          return (
                            <div
                              key={`photo-slot-${slot}`}
                              className="grid gap-1.5 sm:gap-2">
                              {photo ? (
                                <div
                                  className="profile-photo-tile group relative overflow-hidden border-4 border-black bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]"
                                  style={{ aspectRatio: CARD_PHOTO_RATIO }}>
                                  <img
                                    src={photo}
                                    alt={`Photo ${slot + 1}`}
                                    className="h-full w-full object-cover"
                                  />
                                  {slot === 0 && (
                                    <div className="absolute left-0 top-0 bg-black px-2 py-0.5">
                                      <span className="font-pixel text-[7px] uppercase text-white">
                                        Main
                                      </span>
                                    </div>
                                  )}
                                  {photosLocked ? (
                                    <div className="absolute bottom-0 right-0 flex items-center gap-1 bg-[#10b981] px-1.5 py-0.5">
                                      <Lock
                                        size={8}
                                        className="text-white"
                                      />
                                      <span className="font-pixel text-[6px] uppercase text-white">
                                        Verified
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="profile-photo-actions absolute inset-0 flex items-center justify-center gap-2 bg-ink/0 opacity-0 transition-all duration-150 group-hover:bg-ink/50 group-hover:opacity-100">
                                      <button
                                        type="button"
                                        onClick={() => openCropForSlot(slot)}
                                        className="profile-photo-action profile-photo-action--crop flex items-center gap-1 border-2 border-black bg-white px-2 py-1 font-pixel text-[7px] uppercase text-black">
                                        <Crop size={11} />
                                        Crop
                                      </button>
                                      {slot !== 0 && (
                                        <button
                                          type="button"
                                          onClick={() => movePhotoToFront(slot)}
                                          className="profile-photo-action profile-photo-action--main border-2 border-black bg-white px-2 py-1 font-pixel text-[7px] uppercase text-black">
                                          Make Main
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => removePhoto(slot)}
                                        className="profile-photo-action profile-photo-action--remove flex h-8 w-8 items-center justify-center border-2 border-black bg-alert"
                                        aria-label={`Remove photo ${slot + 1}`}>
                                        <X
                                          size={13}
                                          strokeWidth={3}
                                          className="text-white"
                                        />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : photosLocked ? (
                                <div
                                  className="flex flex-col items-center justify-center gap-1 border-4 border-dashed border-black/15 bg-black/5 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:gap-2 sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]"
                                  style={{ aspectRatio: CARD_PHOTO_RATIO }}>
                                  <Lock
                                    size={14}
                                    className="text-ink/20 sm:h-5 sm:w-5"
                                  />
                                  <span className="font-pixel text-[6px] uppercase text-ink/30 sm:text-[7px]">
                                    Locked
                                  </span>
                                </div>
                              ) : (
                                <label
                                  className="relative flex cursor-pointer flex-col items-center justify-center gap-1 border-4 border-dashed border-black/30 bg-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-all hover:bg-[#f3f7ff] sm:gap-2 sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]"
                                  style={{ aspectRatio: CARD_PHOTO_RATIO }}>
                                  <span className="font-pixel text-lg text-ink/20 sm:text-3xl">
                                    {slot + 1}
                                  </span>
                                  <ImagePlus
                                    size={16}
                                    className="text-ink/30 sm:h-5 sm:w-5"
                                  />
                                  <span className="font-pixel text-[6px] uppercase text-ink/40 sm:text-[7px]">
                                    Upload
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={handlePrimaryPhotoChange}
                                  />
                                </label>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Live Face Check (moved below photos, logic unchanged) */}
                    <div
                      className={`border-4 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-colors rounded-none sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] ${selfieVerified ? "bg-[#eafff5]" : "bg-white"}`}>
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 sm:gap-3 sm:px-3.5 sm:py-3">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 border-black transition-colors sm:h-9 sm:w-9 ${selfieVerified ? "bg-[#10b981]" : "bg-white"}`}>
                            {selfieVerified ? (
                              <Check
                                size={17}
                                strokeWidth={3}
                                className="text-black"
                              />
                            ) : (
                              <Camera
                                size={16}
                                className="text-ink/60"
                              />
                            )}
                          </div>
                          <div>
                            <p className="font-pixel text-[7px] uppercase text-ink sm:text-[9px]">
                              Live Face Check{" "}
                              {requiresLiveVerification ? "*" : "(optional)"}
                            </p>
                            <p className="mt-0.5 font-sans text-[9px] leading-tight text-ink/55 sm:text-[10px]">
                              {!requiresLiveVerification
                                ? "Already verified. Re-check is only needed if all 3 verification photos are replaced."
                                : selfieVerified
                                  ? "Identity confirmed."
                                  : verificationLoading
                                    ? "Analyzing your selfie against photos..."
                                    : photos.length < 1
                                      ? "Upload a profile photo above to enable live verification."
                                      : "Pass all liveness checks to verify"}
                            </p>
                          </div>
                        </div>
                        {requiresLiveVerification &&
                          !selfieVerified &&
                          !cameraOpen && (
                            <PixelButton
                              variant="action"
                              className="shrink-0 px-2 py-1 text-[7px] sm:px-3 sm:py-1.5 sm:text-[8px]"
                              onClick={openCamera}
                              disabled={
                                verificationLoading || photos.length < 1
                              }>
                              <Camera size={12} />
                              {verificationLoading
                                ? "Analyzing..."
                                : verificationPhoto
                                  ? "Retake"
                                  : "Start Check"}
                            </PixelButton>
                          )}
                      </div>

                      {verificationLoading && verificationPhoto && (
                        <div className="mx-3.5 mb-3 flex items-center gap-3 border-t-2 border-ink/15 pt-3">
                          <div className="relative shrink-0">
                            <img
                              src={verificationPhoto}
                              alt="Selfie"
                              className="h-14 w-14 border-2 border-black object-cover"
                            />
                            <div className="absolute inset-0 animate-pulse border-2 border-[#10b981] opacity-60" />
                          </div>
                          <div>
                            <p className="font-pixel text-[8px] uppercase text-ink">
                              Comparing faces...
                            </p>
                            <div className="mt-2 flex gap-1">
                              {[0, 1, 2].map((i) => (
                                <div
                                  key={i}
                                  className="h-2 w-2 animate-bounce bg-ink"
                                  style={{ animationDelay: `${i * 0.15}s` }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {!cameraOpen &&
                        !verificationLoading &&
                        verificationPhoto && (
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
                        <p className="px-3.5 pb-3 font-sans text-[11px] text-alert">
                          {cameraError}
                        </p>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Step 2 - Your Vibe */}
              {step === 2 && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.18 }}>
                  <div className="grid gap-2.5 sm:gap-5">
                    <div>
                      <PixelLabel>Relationship Intent *</PixelLabel>
                      <PixelSelectField
                        value={relationshipIntent}
                        onChange={setRelationshipIntent}
                        options={RELATIONSHIP_INTENT_OPTIONS}
                        placeholder="Select relationship intent"
                      />
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                        <PixelLabel>Vibe Tags *</PixelLabel>
                        <span className="border-2 border-black bg-white px-1.5 py-0.5 font-pixel text-[7px] uppercase text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] sm:border-4 sm:px-2 sm:py-1 sm:text-[9px] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                          {interests.length}/5 selected
                        </span>
                      </div>
                      <div className="relative">
                        <Search
                          size={13}
                          className="pointer-events-none absolute left-2.5 top-2.5 text-black/45 sm:left-3 sm:top-3.5 sm:h-[14px] sm:w-[14px]"
                        />
                        <input
                          value={vibeTagQuery}
                          onChange={(event) => {
                            setVibeTagQuery(event.target.value.slice(0, 40));
                            setVibeTagMenuOpen(true);
                          }}
                          onFocus={handleVibeTagInputFocus}
                          onBlur={handleVibeTagInputBlur}
                          placeholder={
                            interests.length >= 5
                              ? "Maximum 5 tags selected"
                              : "Search and add vibe tags"
                          }
                          className={`${RETRO_FIELD_CLASS} pl-7 sm:pl-8 ${interests.length >= 5 ? "cursor-not-allowed bg-black/5" : ""}`}
                          disabled={interests.length >= 5}
                        />
                        {vibeTagMenuOpen &&
                          filteredVibeTagOptions.length > 0 &&
                          interests.length < 5 && (
                            <div className="absolute z-10 mt-2 max-h-52 w-full overflow-y-auto border-4 border-black bg-white shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                              {filteredVibeTagOptions.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onMouseDown={(event) =>
                                    event.preventDefault()
                                  }
                                  onClick={() => handleVibeTagSelect(tag)}
                                  className="flex w-full items-center justify-between border-b-2 border-black/10 px-3 py-2 text-left transition-colors hover:bg-[#fff3c4] last:border-b-0">
                                  <span className="font-pixel text-[8px] uppercase text-black">
                                    {tag}
                                  </span>
                                  <Plus
                                    size={12}
                                    className="text-black"
                                  />
                                </button>
                              ))}
                            </div>
                          )}
                      </div>
                      {!!interests.length && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 sm:mt-2 sm:gap-2">
                          {interests.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleVibeTag(tag)}
                              className="inline-flex items-center gap-1 border-2 border-black bg-[#FFD12B] px-1.5 py-0.5 font-pixel text-[6px] uppercase text-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] sm:gap-1.5 sm:border-4 sm:px-2.5 sm:py-1.5 sm:text-[8px] sm:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                              {tag}
                              <X
                                size={9}
                                className="text-black sm:h-[11px] sm:w-[11px]"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      {interests.length >= 5 && (
                        <p className="mt-1.5 font-sans text-[10px] text-ink/60 sm:mt-2 sm:text-[11px]">
                          You can select up to 5 vibe tags.
                        </p>
                      )}
                    </div>

                    <div>
                      <PixelLabel>Profile Anthem</PixelLabel>
                      {!profileAnthemUrl && !anthemPickerOpen && (
                        <button
                          type="button"
                          onClick={handleOpenAnthemPicker}
                          className="mt-1 flex w-full items-center justify-center gap-1.5 border-4 border-black bg-white px-2 py-2 font-pixel text-[7px] uppercase text-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-colors hover:bg-[#fff3c4] sm:gap-2 sm:px-3 sm:py-3 sm:text-[9px] sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                          <Plus size={13} />
                          Add Profile Anthem
                        </button>
                      )}

                      {anthemPickerOpen && (
                        <div className="mt-1 grid gap-1.5 border-4 border-black bg-white p-2 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] sm:gap-2 sm:p-3 sm:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)]">
                          <div className="relative">
                            <Search
                              size={13}
                              className="pointer-events-none absolute left-2.5 top-2.5 text-black/45 sm:left-3 sm:top-3.5 sm:h-[14px] sm:w-[14px]"
                            />
                            <input
                              value={anthemSearchQuery}
                              onChange={(event) =>
                                handleAnthemInputChange(event.target.value)
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  handleAnthemSearchSubmit();
                                }
                              }}
                              onFocus={handleAnthemInputFocus}
                              onBlur={handleAnthemInputBlur}
                              placeholder="Search iTunes songs"
                              className={`${RETRO_FIELD_CLASS} pl-7 pr-20 sm:pl-8 sm:pr-24`}
                            />
                            <button
                              type="button"
                              onClick={handleCloseAnthemPicker}
                              className="absolute right-1.5 top-1.5 border-2 border-black bg-white p-0.5 transition-colors hover:bg-[#fff3c4] sm:right-2 sm:top-2.5"
                              aria-label="Close anthem search">
                              <X
                                size={12}
                                className="text-black"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={handleAnthemSearchSubmit}
                              disabled={anthemSearchLoading}
                              className={`absolute right-8 top-1.5 border-2 border-black px-1.5 py-1 font-pixel text-[6px] uppercase transition-colors sm:right-9 sm:top-2 sm:px-2 sm:text-[7px] ${
                                anthemSearchLoading
                                  ? "bg-white text-ink/40"
                                  : "bg-[#FFD12B] text-black hover:bg-[#ffe070]"
                              }`}>
                              Search
                            </button>
                          </div>

                          {anthemSearchLoading && (
                            <p className="font-sans text-[10px] text-ink/65 sm:text-[11px]">
                              Searching tracks...
                            </p>
                          )}

                          {anthemSearchError && (
                            <p className="font-sans text-[10px] text-alert sm:text-[11px]">
                              {anthemSearchError}
                            </p>
                          )}

                          {showAnthemResults && (
                            <div className="max-h-32 overflow-y-auto border-4 border-black bg-white sm:max-h-56">
                              {!anthemSearchLoading &&
                                !anthemResults.length &&
                                !anthemSearchError && (
                                  <p className="px-3 py-3 font-pixel text-[8px] uppercase text-black/60">
                                    No songs found. Try another search.
                                  </p>
                                )}
                              {anthemResults.map((track) => (
                                <button
                                  key={`${track.id}-${track.previewUrl}`}
                                  type="button"
                                  onMouseDown={(event) =>
                                    event.preventDefault()
                                  }
                                  onClick={() => handleSelectAnthemTrack(track)}
                                  className="flex w-full items-center gap-2 border-b-2 border-black/15 px-2 py-2 text-left transition-colors hover:bg-[#fff3c4] last:border-b-0">
                                  {track.thumbnail ? (
                                    <img
                                      src={track.thumbnail}
                                      alt=""
                                      className="h-10 w-10 shrink-0 border-2 border-black object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-black bg-[#FFD12B]">
                                      <Music2
                                        size={12}
                                        className="text-black"
                                      />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="truncate font-pixel text-[7px] uppercase text-black">
                                      {track.title}
                                    </p>
                                    <p className="truncate font-sans text-[11px] text-ink/70">
                                      {track.artist || "Unknown artist"}
                                    </p>
                                    {track.album && (
                                      <p className="truncate font-sans text-[10px] text-black/45">
                                        {track.album}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {profileAnthemUrl && !anthemPickerOpen && (
                        <ProfileAnthemMiniPlayer
                          track={{
                            title: profileAnthem,
                            artist: profileAnthemArtist,
                            previewUrl: profileAnthemUrl,
                            artwork: anthemThumbnail,
                          }}
                          autoPlaySeed={anthemAutoPlaySeed}
                          onChange={handleOpenAnthemPicker}
                          onRemove={handleRemoveProfileAnthem}
                          onError={setAnthemSearchError}
                        />
                      )}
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
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t-4 border-ink bg-[#FFF9E6] px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:gap-3 sm:px-6 sm:py-3 sm:pb-3">
          {step > 0 ? (
            <PixelButton
              variant="secondary"
              className="min-w-[82px] px-3 py-2 text-[8px] sm:min-w-[100px] sm:text-xs"
              onClick={() => {
                setError("");
                setStep((current) => current - 1);
              }}>
              Back
            </PixelButton>
          ) : (
            <div className="min-w-[82px] sm:min-w-[100px]" />
          )}

          {step < STEPS.length - 1 ? (
            <PixelButton
              variant="primary"
              className="min-w-[82px] px-3 py-2 text-[8px] sm:min-w-[100px] sm:text-xs"
              onClick={handleNext}
              disabled={
                step === 1 &&
                (verificationLoading ||
                  (requiresLiveVerification &&
                    (!verificationPhoto || !selfieVerified)))
              }>
              Next
            </PixelButton>
          ) : (
            <PixelButton
              variant="primary"
              className="min-w-[82px] px-3 py-2 text-[8px] sm:min-w-[100px] sm:text-xs"
              onClick={handleFinish}
              disabled={loading}>
              {loading
                ? "Saving..."
                : isEditMode
                  ? "Save Changes"
                  : "Save Profile"}
            </PixelButton>
          )}
        </div>

        <AnimatePresence>
          {cameraOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 flex items-center justify-center bg-ink/70 p-2 sm:p-4">
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.98 }}
                className="w-full max-w-3xl border-4 border-black bg-white p-3 shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] sm:p-5">
                <div className="grid gap-2 sm:gap-3">
                  <div className="flex justify-center gap-4 sm:gap-6">
                    {LIVENESS_CHALLENGES.map((ch, i) => (
                      <div
                        key={ch.id}
                        className="flex flex-col items-center gap-1">
                        <div
                          className={`flex h-8 w-8 items-center justify-center border-2 border-ink font-pixel text-[9px] transition-all duration-200 ${challengeIndex > i ? "bg-grass border-grass text-cloud" : challengeIndex === i ? "bg-sunny text-ink animate-pulse" : "bg-cloud text-ink/30"}`}>
                          {challengeIndex > i ? (
                            <Check
                              size={12}
                              strokeWidth={3}
                            />
                          ) : (
                            i + 1
                          )}
                        </div>
                        <span
                          className={`text-center font-pixel text-[6px] uppercase leading-tight ${challengeIndex === i ? "text-ink" : challengeIndex > i ? "text-grass" : "text-ink/30"}`}>
                          {ch.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="relative aspect-[3/4] overflow-hidden border-4 border-black bg-ink sm:aspect-video">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full scale-x-[-1] object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div
                        className={`rounded-[50%] border-[6px] transition-all duration-300 w-[86%] h-[90%] sm:w-[74%] sm:h-[86%] ${
                          challengeIndex >= LIVENESS_CHALLENGES.length
                            ? "border-grass shadow-[0_0_0_9999px_rgba(15,23,42,0.45),0_0_24px_6px_rgba(74,222,128,0.55)]"
                            : cameraFaceAligned
                              ? "border-grass shadow-[0_0_0_9999px_rgba(15,23,42,0.50),0_0_18px_4px_rgba(74,222,128,0.35)]"
                              : "border-white/80 shadow-[0_0_0_9999px_rgba(15,23,42,0.55)]"
                        }`}
                      />
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center pb-2">
                      <div
                        className={`border-2 border-ink/60 px-3 py-1 font-pixel text-[8px] uppercase tracking-wide transition-colors duration-200 ${challengeIndex >= LIVENESS_CHALLENGES.length ? "bg-grass/90 text-cloud border-grass" : cameraFaceAligned && challengeIndex < LIVENESS_CHALLENGES.length ? "bg-sunny/90 text-ink" : "bg-ink/80 text-cloud"}`}>
                        {cameraGuideText}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="font-sans text-[10px] text-ink/50">
                      {challengeIndex < LIVENESS_CHALLENGES.length
                        ? `${challengeIndex + 1}/${LIVENESS_CHALLENGES.length}: ${LIVENESS_CHALLENGES[challengeIndex].hint}`
                        : "All checks passed. Hold straight once more."}
                    </p>
                    <PixelButton
                      variant="secondary"
                      className="shrink-0 px-2.5 py-1 text-[8px]"
                      onClick={closeCamera}>
                      Cancel
                    </PixelButton>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {cropModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-50 flex items-start justify-center bg-ink/70 p-4"
              style={{ paddingTop: "24px" }}>
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.98 }}
                className="w-full max-w-xl border-4 border-black bg-white shadow-[8px_8px_0px_0px_rgba(0,0,0,1)]"
                style={{ display: "flex", flexDirection: "column" }}>
                <div className="flex items-center justify-between border-b-4 border-black bg-[#111] px-4 py-3">
                  <p className="font-pixel text-[9px] uppercase text-white">
                    Adjust Photo Crop
                  </p>
                  <button
                    type="button"
                    onClick={handleCropSkip}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                    aria-label="Close crop">
                    <X size={12} />
                  </button>
                </div>
                <div className="p-4">
                  <div
                    ref={cropBoxRef}
                    className="relative mx-auto w-full max-w-md overflow-hidden border-4 border-black bg-black"
                    style={{
                      aspectRatio: 1,
                      touchAction: "none",
                      cursor: cropDragRef.current.dragging
                        ? "grabbing"
                        : "grab",
                    }}
                    onPointerDown={handleCropPointerDown}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerLeave={handleCropPointerUp}>
                    {cropSourceUrl ? (
                      <img
                        src={cropSourceUrl}
                        alt="Crop preview"
                        className="absolute select-none"
                        draggable={false}
                        style={{
                          top: "50%",
                          left: "50%",
                          width: cropReady
                            ? `${Math.round(cropImageSize.width * cropBaseScale)}px`
                            : "100%",
                          height: cropReady
                            ? `${Math.round(cropImageSize.height * cropBaseScale)}px`
                            : "100%",
                          transform: cropTransform,
                          transition: cropDragRef.current.dragging
                            ? "none"
                            : "transform 120ms ease-out",
                          opacity: cropReady ? 1 : 0,
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-white">
                        Loading...
                      </div>
                    )}
                    {!cropReady && cropSourceUrl && (
                      <div className="absolute inset-0 flex items-center justify-center text-white/80">
                        Loading...
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0">
                      {/* rule-of-thirds grid */}
                      <div
                        className="absolute inset-y-0"
                        style={{
                          left: "33.333%",
                          width: 1,
                          background: "rgba(255,255,255,0.45)",
                        }}
                      />
                      <div
                        className="absolute inset-y-0"
                        style={{
                          left: "66.666%",
                          width: 1,
                          background: "rgba(255,255,255,0.45)",
                        }}
                      />
                      <div
                        className="absolute inset-x-0"
                        style={{
                          top: "33.333%",
                          height: 1,
                          background: "rgba(255,255,255,0.45)",
                        }}
                      />
                      <div
                        className="absolute inset-x-0"
                        style={{
                          top: "66.666%",
                          height: 1,
                          background: "rgba(255,255,255,0.45)",
                        }}
                      />
                      {/* outer border */}
                      <div
                        className="absolute inset-0"
                        style={{ border: "2px solid rgba(255,255,255,0.85)" }}
                      />
                      {/* corner brackets */}
                      <div
                        className="absolute top-0 left-0"
                        style={{
                          width: 18,
                          height: 18,
                          borderTop: "3px solid #fff",
                          borderLeft: "3px solid #fff",
                        }}
                      />
                      <div
                        className="absolute top-0 right-0"
                        style={{
                          width: 18,
                          height: 18,
                          borderTop: "3px solid #fff",
                          borderRight: "3px solid #fff",
                        }}
                      />
                      <div
                        className="absolute bottom-0 left-0"
                        style={{
                          width: 18,
                          height: 18,
                          borderBottom: "3px solid #fff",
                          borderLeft: "3px solid #fff",
                        }}
                      />
                      <div
                        className="absolute bottom-0 right-0"
                        style={{
                          width: 18,
                          height: 18,
                          borderBottom: "3px solid #fff",
                          borderRight: "3px solid #fff",
                        }}
                      />
                    </div>
                  </div>

                  <p className="mt-3 font-sans text-[11px] text-ink/70">
                    Drag to select the square region to show.
                  </p>

                  <div className="mt-4 flex items-center justify-end gap-2">
                    {cropIsNew && (
                      <button
                        type="button"
                        onClick={handleCropSkip}
                        className="border-2 border-black bg-white px-3 py-2 font-pixel text-[8px] uppercase text-black">
                        Skip
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCropApply}
                      className="border-2 border-black bg-[#FFD12B] px-4 py-2 font-pixel text-[8px] uppercase text-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)]">
                      Apply Crop
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Verification result popup */}
        <AnimatePresence>
          {verificationPopup && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-ink/65 p-4">
              <motion.div
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                className="w-full max-w-sm border-4 border-ink bg-cloud p-5 shadow-neo">
                <p
                  className={`font-pixel text-xs uppercase ${verificationPopup.tone === "success" ? "text-grass" : "text-alert"}`}>
                  {verificationPopup.title}
                </p>
                <p className="mt-2.5 font-sans text-sm text-ink/80 leading-relaxed">
                  {verificationPopup.message}
                </p>
                <div className="mt-4 flex justify-end">
                  <PixelButton
                    variant={
                      verificationPopup.tone === "success"
                        ? "primary"
                        : "action"
                    }
                    className="px-4 py-2 text-[9px]"
                    onClick={() => setVerificationPopup(null)}>
                    {verificationPopup.tone === "success"
                      ? "Continue"
                      : "Try Again"}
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
