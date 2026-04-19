import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import {
  PixelButton,
  PixelInput,
  PixelLabel,
  PixelTextarea,
} from './PixelUIComponents';
import { upsertMyPublicProfile } from '../api/client';

const INTEREST_OPTIONS = [
  'Music', 'Movies', 'Gaming', 'Cooking', 'Travel',
  'Reading', 'Fitness', 'Art', 'Tech', 'Nature',
  'Photography', 'Dance', 'Anime', 'Sports', 'Food',
  'Fashion', 'Writing', 'Hiking', 'Yoga', 'Coffee',
  'Dogs', 'Cats', 'Astrology', 'DIY', 'Meditation',
  'Podcasts', 'Concerts', 'Theatre', 'Camping', 'Coding',
];

const GENDER_OPTIONS = [
  { value: 'male',   label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other',  label: 'Other' },
];

const STEPS = ['About You', 'Your Interests'];

export default function PublicProfileStepper({ onComplete, onClose, initialProfile = null }) {
  const [step, setStep]               = useState(0);
  const [displayName, setDisplayName] = useState(initialProfile?.display_name ?? '');
  const [bio, setBio]                 = useState(initialProfile?.bio ?? '');
  const [age, setAge]                 = useState(initialProfile?.age ?? '');
  const [gender, setGender]           = useState(initialProfile?.gender ?? '');
  const [avatarUrl, setAvatarUrl]     = useState(initialProfile?.avatar_url ?? '');
  const [interests, setInterests]     = useState(initialProfile?.interests ?? []);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  function toggleInterest(label) {
    setInterests((prev) =>
      prev.includes(label) ? prev.filter((i) => i !== label) : [...prev, label]
    );
  }

  function handleNext() {
    setError('');
    if (step === 0) {
      if (!displayName.trim()) { setError('Display name is required'); return; }
      if (!age || isNaN(Number(age)) || Number(age) < 18) { setError('You must be 18 or older'); return; }
      if (!gender) { setError('Please select your gender'); return; }
    }
    setStep((s) => s + 1);
  }

  async function handleFinish() {
    setError('');
    if (interests.length === 0) { setError('Please pick at least one interest'); return; }

    setLoading(true);
    try {
      const result = await upsertMyPublicProfile({
        display_name: displayName.trim(),
        bio:          bio.trim() || null,
        age:          Number(age),
        gender,
        avatar_url:   avatarUrl.trim() || null,
        interests,
      });
      onComplete?.(result.profile ?? result);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6"
      style={{ background: 'rgba(0,0,0,0.8)' }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="relative w-full max-w-md bg-cloud border-4 border-ink shadow-neo flex flex-col overflow-hidden"
      >
        {/* Close button */}
        {onClose && (
          <button
            onClick={onClose}
            className="absolute -top-4 -right-4 w-10 h-10 bg-alert text-cloud border-4 border-ink flex items-center justify-center hover:bg-sunny hover:text-ink active:translate-y-1 active:translate-x-1 shadow-neo z-10 cursor-pointer transition-colors"
          >
            <X size={18} strokeWidth={3} />
          </button>
        )}

        {/* Header */}
        <div className="bg-sunny border-b-4 border-ink px-4 sm:px-6 py-3 sm:py-4">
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

        {/* Body */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 flex-1 overflow-y-auto max-h-[65vh]">
          <AnimatePresence mode="wait">

            {step === 0 && (
              <motion.div
                key="step0"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
                className="grid gap-3 sm:gap-4"
              >
                <div>
                  <PixelLabel>Display Name *</PixelLabel>
                  <PixelInput
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How others will see you"
                    maxLength={40}
                    autoFocus
                  />
                </div>

                <div>
                  <PixelLabel>Age *</PixelLabel>
                  <PixelInput
                    type="number"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Must be 18+"
                    min={18}
                    max={99}
                  />
                </div>

                <div>
                  <PixelLabel>Gender *</PixelLabel>
                  <div className="flex gap-2 mt-1">
                    {GENDER_OPTIONS.map(({ value, label }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setGender(value)}
                        className={
                          'flex-1 font-pixel text-[8px] sm:text-[9px] uppercase py-2 border-4 border-ink transition-all duration-100 cursor-pointer ' +
                          (gender === value
                            ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                            : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5 hover:shadow-neo')
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <PixelLabel>Bio <span className="font-sans normal-case text-ink/40 tracking-normal">(optional)</span></PixelLabel>
                  <PixelTextarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="A few words about yourself..."
                    maxLength={200}
                    rows={3}
                  />
                  <p className="font-sans text-[10px] text-ink/40 mt-1 text-right">{bio.length}/200</p>
                </div>

                <div>
                  <PixelLabel>Profile Photo URL <span className="font-sans normal-case text-ink/40 tracking-normal">(optional)</span></PixelLabel>
                  <PixelInput
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    type="url"
                  />
                  {avatarUrl && (
                    <div className="mt-2 w-14 h-14 border-4 border-ink overflow-hidden bg-ink/10">
                      <img
                        src={avatarUrl}
                        alt="preview"
                        className="w-full h-full object-cover"
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.18 }}
              >
                <p className="font-sans text-xs sm:text-sm text-ink/60 mb-3 sm:mb-4">
                  Pick at least one — this helps match you with others.
                </p>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((label) => {
                    const active = interests.includes(label);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleInterest(label)}
                        className={
                          'font-pixel text-[8px] sm:text-[9px] uppercase px-2.5 sm:px-3 py-1.5 border-2 sm:border-4 border-ink transition-all duration-100 cursor-pointer ' +
                          (active
                            ? 'bg-ink text-cloud shadow-none translate-x-[2px] translate-y-[2px]'
                            : 'bg-cloud text-ink shadow-neo-sm hover:-translate-y-0.5 hover:shadow-neo')
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <p className="font-pixel text-[8px] text-ink/50 mt-3 uppercase">
                  {interests.length} selected
                </p>
              </motion.div>
            )}

          </AnimatePresence>

          {error && (
            <div className="bg-alert/15 border-4 border-alert text-alert px-3 py-2 text-[11px] sm:text-sm mt-4 font-sans">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t-4 border-ink px-4 sm:px-6 py-3 sm:py-4 flex justify-between items-center gap-3 bg-cloud">
          {step > 0 ? (
            <PixelButton variant="secondary" onClick={() => { setError(''); setStep((s) => s - 1); }}>
              ← Back
            </PixelButton>
          ) : (
            <div />
          )}
          {step < STEPS.length - 1 ? (
            <PixelButton variant="primary" onClick={handleNext}>
              Next →
            </PixelButton>
          ) : (
            <PixelButton variant="action" onClick={handleFinish} disabled={loading}>
              {loading ? 'Saving...' : 'Enter Public Room →'}
            </PixelButton>
          )}
        </div>
      </motion.div>
    </div>
  );
}
