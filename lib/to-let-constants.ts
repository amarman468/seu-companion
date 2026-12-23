export const TO_LET_MODES = ["OFFERING", "WANTED"] as const;
export type ToLetMode = (typeof TO_LET_MODES)[number];

export const TO_LET_PROPERTY_TYPES = [
  "Seat",
  "Single Room",
  "Shared Room",
  "Sublet",
  "Full Flat",
  "Hostel",
] as const;
export type ToLetPropertyType = (typeof TO_LET_PROPERTY_TYPES)[number];

export const TO_LET_GENDER_PREFS = ["Male", "Female", "Family", "Any"] as const;
export type ToLetGenderPref = (typeof TO_LET_GENDER_PREFS)[number];

export const TO_LET_AREAS = [
  "Tejgaon",
  "Nakhalpara",
  "Farmgate",
  "Niketan",
  "Mohakhali",
  "Hatirjheel",
  "Badda",
  "Rampura",
  "Gulshan",
  "Banani",
  "Dhanmondi",
  "Mohammadpur",
  "Mirpur",
  "Uttara",
  "Motijheel",
  "Other",
] as const;
export type ToLetArea = (typeof TO_LET_AREAS)[number];

export const TO_LET_AMENITIES = [
  "Wi-Fi",
  "Attached Bath",
  "Balcony",
  "Lift",
  "Generator / IPS",
  "Meal System",
  "Line Gas",
  "AC",
  "Furnished",
  "24/7 Security",
  "Bike Parking",
] as const;
export type ToLetAmenity = (typeof TO_LET_AMENITIES)[number];

export const TO_LET_DISTANCE_PRESETS = [
  "Walking (≤ 10 min)",
  "10–20 min (Rickshaw/Bus)",
  "20–40 min commute",
  "Along SEU Bus Route",
] as const;

export const TO_LET_MAX_PHOTOS_HARD_CAP = 4;
export const TO_LET_MAX_PHOTO_BYTES = 2_000_000; // 2 MB per photo
export const TO_LET_MAX_TOTAL_UPLOAD_BYTES = 6_000_000; // 6 MB total photos per listing
export const TO_LET_MAX_MULTIPART_BODY_BYTES = 7_000_000; // Hard cap before parsing FormData

export const TO_LET_ALLOWED_PHOTO_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
