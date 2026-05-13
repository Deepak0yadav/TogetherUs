// Server-side face descriptor verification — pure math, no ML.
// Frontend computes 128-dim embeddings via @vladmandic/face-api (browser GPU).
//
// Empirical face-api (SsdMobilenetv1) euclidean distances:
//   Same person, good conditions   : 0.20 – 0.44
//   Same person, harder conditions : 0.44 – 0.52
//   Ambiguous zone (overlap)       : 0.52 – 0.58
//   Different people               : 0.58 – 1.20
//
// We operate in security mode: false-negatives (real user rejected) are
// acceptable; false-positives (wrong person passes) are not.

const STRICT_MATCH    = 0.44;  // high-confidence same person
const STANDARD_MATCH  = 0.52;  // acceptable same person — main pass gate
const CROSS_PHOTO_MAX = 0.68;  // max distance between two reference photos of the same person
                                // (above this = likely different people in uploads)

function euclidean(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

export function verifyDescriptors(referenceDescriptors, selfieDescriptor) {
  if (!Array.isArray(selfieDescriptor) || selfieDescriptor.length < 64) {
    return { matched: false, reason: 'Invalid selfie descriptor' };
  }

  const validRefs = (referenceDescriptors ?? []).filter(
    (d) => Array.isArray(d) && d.length >= 64,
  );

  if (validRefs.length < 1) {
    return { matched: false, reason: 'No valid reference photos provided' };
  }

  // ── Layer 1: cross-photo identity consistency ────────────────────────────
  // Reference photos should agree with each other, but hard-angle/sunglasses
  // photos can be noisy. Treat cross-photo inconsistency as a risk signal:
  // if refs disagree, the live selfie must match the primary profile photo.
  let crossPhotoIssue = false;
  let maxCrossPhotoDistance = null;

  if (validRefs.length >= 2) {
    for (let i = 0; i < validRefs.length; i++) {
      for (let j = i + 1; j < validRefs.length; j++) {
        const d = euclidean(validRefs[i], validRefs[j]);
        maxCrossPhotoDistance = Math.max(maxCrossPhotoDistance ?? 0, d);
        if (d > CROSS_PHOTO_MAX) {
          crossPhotoIssue = true;
        }
      }
    }
  }

  // ── Layer 2: selfie-to-reference distances ───────────────────────────────
  const distances = validRefs
    .map((ref, index) => ({ index, distance: euclidean(ref, selfieDescriptor) }))
    .sort((a, b) => a.distance - b.distance);

  const sortedDistances = distances
    .map(({ distance }) => distance)
    .sort((a, b) => a - b);

  const best = sortedDistances[0];
  const primaryDistance = distances.find(({ index }) => index === 0)?.distance ?? best;

  // Count how many reference photos independently agree at each threshold.
  const strictSupport   = sortedDistances.filter((d) => d <= STRICT_MATCH).length;
  const standardSupport = sortedDistances.filter((d) => d <= STANDARD_MATCH).length;

  // Required agreement: ceil(n/2) — at least half the reference photos must match.
  //   1 photo → 1   (must match)
  //   2 photos → 1  (1 of 2 must match — handles sunglasses/angle variation)
  //   3 photos → 2  (majority)
  const majority = Math.ceil(validRefs.length / 2);

  // ── Matching rule ────────────────────────────────────────────────────────
  // The selfie must be within STANDARD_MATCH for at least majority refs.
  // If refs disagree with each other, fall back to the primary profile photo
  // as the trusted identity anchor so a noisy secondary photo cannot block.
  const primaryMatched = primaryDistance <= STANDARD_MATCH;
  const majorityMatched = standardSupport >= majority;
  const matched = best <= STANDARD_MATCH && (crossPhotoIssue ? primaryMatched : majorityMatched);

  return {
    matched,
    distance: best != null ? Number(best.toFixed(4)) : null,
    confidence: matched
      ? (strictSupport >= majority ? 'high' : 'medium')
      : 'none',
    referenceCount: validRefs.length,
    support: standardSupport,
    requiredSupport: crossPhotoIssue ? 1 : majority,
    primaryDistance: primaryDistance != null ? Number(primaryDistance.toFixed(4)) : null,
    maxCrossPhotoDistance: maxCrossPhotoDistance != null ? Number(maxCrossPhotoDistance.toFixed(4)) : null,
    crossPhotoIssue,
    reason: matched
      ? 'Face verified'
      : best > STANDARD_MATCH
        ? `Selfie does not match your profile photos (distance ${Number(best.toFixed(4))} exceeds ${STANDARD_MATCH} threshold)`
        : crossPhotoIssue && !primaryMatched
          ? 'Your uploaded photos are inconsistent, and your live selfie did not match your main profile photo'
          : 'Not enough of your profile photos matched your selfie — try better lighting or a clearer angle',
  };
}
