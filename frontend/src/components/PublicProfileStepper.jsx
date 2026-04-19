import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
  'Anime', 'Tech', 'Art', 'Food', 'Study sessions', 'Business',
];

const GENDER_OPTIONS = [
  { value: 'male', label: 'Man' },
  { value: 'female', label: 'Woman' },
  { value: 'other', label: 'Other' },
];

const INTERESTED_IN_OPTIONS = ['Men', 'Women', 'Everyone', 'Custom'];
const PERSONALITY_OPTIONS = ['Introvert', 'Ambivert', 'Extrovert'];
const CONVERSATION_STYLE_OPTIONS = ['Funny', 'Deep talks', 'Chill', 'Energetic', 'Flirty', 'Intellectual'];
const RELATIONSHIP_INTENT_OPTIONS = ['Serious relationship', 'Casual dating', 'New friends first', 'Open to see where it goes'];
const SMOKING_OPTIONS = ['No', 'Occasionally', 'Yes'];
const DRINKING_OPTIONS = ['No', 'Socially', 'Yes'];
const FITNESS_OPTIONS = ['Low key', 'Active', 'Gym regular', 'Athletic'];
const SLEEP_OPTIONS = ['Early bird', 'Night owl'];
const EVENT_TIME_OPTIONS = ['Morning', 'Evening', 'Late Night'];
const SESSION_TYPE_OPTIONS = ['Voice only', 'Video', 'Text first then voice'];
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
          className="absolute top-0 right-0 w-7 h-7 bg-alert text-cloud border-l-4 border-b-4 border-ink flex items-center justify-center"
        >
          <X size={12} strokeWidth={3} />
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
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

function StepFrame({ children }) {
  return <div className="grid gap-2.5 content-start">{children}</div>;
}

export default function PublicProfileStepper({ onComplete, onClose, initialProfile = null }) {
  const authUser = useAuthStore((state) => state.user);

  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState(initialProfile?.display_name ?? '');
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile?.date_of_birth?.slice?.(0, 10) ?? '');
  const [gender, setGender] = useState(initialProfile?.gender ?? '');
  const [interestedIn, setInterestedIn] = useState(initialProfile?.interested_in ?? []);
  const [interestedInCustom, setInterestedInCustom] = useState('');
  const [cityRegion, setCityRegion] = useState(initialProfile?.city_region ?? '');
  const [languagesInput, setLanguagesInput] = useState((initialProfile?.languages ?? []).join(', '));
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
  const [relationshipIntent, setRelationshipIntent] = useState(initialProfile?.relationship_intent ?? '');
  const [interests, setInterests] = useState(initialProfile?.interests ?? []);
  const [smoking, setSmoking] = useState(initialProfile?.smoking ?? '');
  const [drinking, setDrinking] = useState(initialProfile?.drinking ?? '');
  const [fitnessLevel, setFitnessLevel] = useState(initialProfile?.fitness_level ?? '');
  const [sleepSchedule, setSleepSchedule] = useState(initialProfile?.sleep_schedule ?? '');
  const [preferredEventTimes, setPreferredEventTimes] = useState(initialProfile?.preferred_event_times ?? []);
  const [preferredSessionTypes, setPreferredSessionTypes] = useState(initialProfile?.preferred_session_types ?? []);
  const [comfortableAgeMin, setComfortableAgeMin] = useState(initialProfile?.comfortable_age_min ?? 21);
  const [comfortableAgeMax, setComfortableAgeMax] = useState(initialProfile?.comfortable_age_max ?? 35);
  const [phoneVerified, setPhoneVerified] = useState(Boolean(initialProfile?.phone_verified));
  const [selfieVerified, setSelfieVerified] = useState(Boolean(initialProfile?.selfie_verified));
  const [verificationPhoto, setVerificationPhoto] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [communityRulesAccepted, setCommunityRulesAccepted] = useState(Boolean(initialProfile?.community_rules_accepted));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const age = useMemo(() => calculateAgeFromDob(dateOfBirth), [dateOfBirth]);
  const emailVerified = Boolean(authUser?.isVerified);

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

  function getInterestedInValues() {
    if (!interestedIn.includes('Custom')) return interestedIn;
    return [...interestedIn.filter((item) => item !== 'Custom'), ...splitListInput(interestedInCustom)];
  }

  function validateStep(currentStep) {
    if (currentStep === 0) {
      const languages = splitListInput(languagesInput);
      if (!displayName.trim()) return 'Display name is required.';
      if (!dateOfBirth || !age || Number(age) < 18) return 'You must be 18 or older.';
      if (!gender) return 'Please select your gender.';
      if (getInterestedInValues().length === 0) return 'Choose who you are interested in.';
      if (!cityRegion.trim()) return 'City / region is required.';
      if (languages.length === 0) return 'Please add at least one language.';
    }

    if (currentStep === 1) {
      if (photos.length < 3) return 'Please upload 3 clear photos.';
      if (!bio.trim()) return 'Short bio is required.';
    }

    if (currentStep === 2) {
      if (!personality) return 'Pick your personality vibe.';
      if (conversationStyles.length === 0) return 'Pick at least one conversation style.';
      if (!relationshipIntent) return 'Choose your relationship intent.';
    }

    if (currentStep === 3) {
      if (interests.length === 0) return 'Pick at least one interest.';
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
        date_of_birth: dateOfBirth,
        interested_in: getInterestedInValues(),
        city_region: cityRegion.trim(),
        languages: splitListInput(languagesInput),
        interests,
        avatar_url: photos[0] || null,
        additional_photo_urls: photos.slice(1),
        intro_video_url: null,
        age: Number(age),
        personality,
        conversation_styles: conversationStyles,
        relationship_intent: relationshipIntent,
        smoking: smoking || null,
        drinking: drinking || null,
        fitness_level: fitnessLevel || null,
        sleep_schedule: sleepSchedule || null,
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
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePrimaryPhotoChange(event) {
    const files = Array.from(event.target.files ?? []).slice(0, 3);
    if (!files.length) return;

    try {
      const urls = await Promise.all(files.map((file) => readFileAsDataUrl(file)));
      setPhotos(urls.slice(0, 3));
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load those photos.');
    }
  }

  async function openCamera() {
    setCameraError('');
    setError('');

    try {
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

  function closeCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  function captureVerificationPhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is not ready yet.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const snapshot = canvas.toDataURL('image/jpeg', 0.92);

    setVerificationPhoto(snapshot);
    setSelfieVerified(true);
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
    if (!photos.length) {
      setSelfieVerified(Boolean(initialProfile?.selfie_verified));
    }
  }, [photos.length, initialProfile?.selfie_verified]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(0,0,0,0.8)' }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 20 }}
        className="relative w-full max-w-md bg-cloud border-4 border-ink shadow-neo flex flex-col overflow-hidden h-[min(72vh,560px)]"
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

        <div className="px-4 sm:px-5 py-2.5 sm:py-3 flex-1 min-h-0 overflow-y-auto">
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
                      <PixelLabel>Display Name *</PixelLabel>
                      <PixelInput
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Not your legal full name"
                        maxLength={40}
                        autoFocus
                      />
                    </div>
                    <div>
                      <PixelLabel>Age / DOB *</PixelLabel>
                      <PixelInput
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().slice(0, 10)}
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
                      <PixelLabel>City / Region *</PixelLabel>
                      <PixelInput
                        value={cityRegion}
                        onChange={(e) => setCityRegion(e.target.value)}
                        placeholder="For timezone + local events"
                        maxLength={120}
                      />
                    </div>

                    <div>
                      <PixelLabel>Language(s) Spoken *</PixelLabel>
                      <PixelInput
                        value={languagesInput}
                        onChange={(e) => setLanguagesInput(e.target.value)}
                        placeholder="English, Hindi"
                      />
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

                  <div className="grid gap-2.5">
                    <div className="grid gap-2">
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

                      <div className="border-4 border-ink bg-action/10 px-3 py-2">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink">Camera Authenticity Check</p>
                            <p className="font-sans text-[11px] text-ink/55 mt-1">
                              Open the camera and capture a live verification photo.
                            </p>
                          </div>
                          <PixelButton variant="action" className="px-3 py-2 text-[8px] sm:text-[9px]" onClick={openCamera}>
                            <Camera size={14} />
                            Open Camera
                          </PixelButton>
                        </div>

                        {cameraOpen ? (
                          <div className="mt-2 grid gap-1.5">
                            <div className="border-4 border-ink overflow-hidden bg-ink/10">
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="w-full h-24 object-cover"
                              />
                            </div>
                            <div className="flex gap-2 justify-end">
                              <PixelButton variant="secondary" className="px-3 py-2 text-[8px] sm:text-[9px]" onClick={closeCamera}>
                                Cancel
                              </PixelButton>
                              <PixelButton variant="primary" className="px-3 py-2 text-[8px] sm:text-[9px]" onClick={captureVerificationPhoto}>
                                Capture
                              </PixelButton>
                            </div>
                          </div>
                        ) : null}

                        {cameraError ? (
                          <p className="font-sans text-[11px] text-alert mt-2">{cameraError}</p>
                        ) : null}

                        {verificationPhoto ? (
                          <div className="mt-3 flex items-center gap-3">
                            <MediaTile src={verificationPhoto} />
                            <p className="font-sans text-[11px] text-ink/60">
                              Verification photo captured.
                            </p>
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <PixelLabel>Short Bio *</PixelLabel>
                        <PixelTextarea
                          value={bio}
                          onChange={(e) => setBio(e.target.value.slice(0, 120))}
                          placeholder="Coffee addict who loves deep talks."
                          maxLength={120}
                          rows={2}
                          className="py-2 text-xs sm:text-sm"
                        />
                        <p className="font-sans text-[10px] text-ink/40 mt-1 text-right">{bio.length}/120</p>
                      </div>
                    </div>

                    <div>
                      <p className="font-pixel text-[8px] sm:text-[9px] uppercase text-ink/60 mb-2">Photo Preview</p>
                      <div className="grid grid-cols-3 gap-2">
                        {[0, 1, 2].map((slot) => {
                          const photo = photos[slot];
                          return photo ? (
                            <div key={`${photo.slice(0, 24)}-${slot}`} className="grid gap-1.5">
                              <MediaTile src={photo} onRemove={() => removePhoto(slot)} />
                              <div className="flex justify-center">
                                <PixelButton
                                  variant={slot === 0 ? 'primary' : 'secondary'}
                                  className="px-2 py-1.5 text-[8px] sm:text-[9px]"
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

                      <div className="border-4 border-ink bg-sunny/20 px-3 py-2 mt-2.5">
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
                    <PixelLabel>Relationship Intent *</PixelLabel>
                    <div className="grid md:grid-cols-2 gap-2">
                      {RELATIONSHIP_INTENT_OPTIONS.map((option) => (
                        <ChipButton
                          key={option}
                          active={relationshipIntent === option}
                          onClick={() => setRelationshipIntent(option)}
                          className="w-full text-left justify-start"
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
                        onClick={() => toggleItem(setInterests, label, 5)}
                      >
                        {label}
                      </ChipButton>
                    ))}
                  </div>
                  <p className="font-pixel text-[8px] text-ink/50 uppercase">
                    {interests.length} / 5 selected
                  </p>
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

                  <div className="grid md:grid-cols-2 gap-3">
                    <div>
                      <PixelLabel>Comfortable Age Range Min *</PixelLabel>
                      <PixelInput
                        type="number"
                        min={18}
                        max={99}
                        value={comfortableAgeMin}
                        onChange={(e) => setComfortableAgeMin(e.target.value)}
                      />
                    </div>
                    <div>
                      <PixelLabel>Comfortable Age Range Max *</PixelLabel>
                      <PixelInput
                        type="number"
                        min={18}
                        max={99}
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
                    onChange={setSelfieVerified}
                    hint="Recommended."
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
            <PixelButton variant="primary" className="min-w-[112px]" onClick={handleNext}>
              Next
            </PixelButton>
          ) : (
            <PixelButton variant="action" className="min-w-[112px]" onClick={handleFinish} disabled={loading}>
              {loading ? 'Saving...' : 'Enter Public Room'}
            </PixelButton>
          )}
        </div>
      </motion.div>
    </div>
  );
}
