export const branches: Record<string, string> = {
  BUCURESTI: "București",
  CLUJ_NAPOCA: "Cluj-Napoca",
  TIMISOARA: "Timișoara",
  PITESTI: "Pitești",
  BUZAU: "Buzău",
};

export const eventZone = "Europe/Bucharest";
export const maxPhotos = 10;
export const maxUploadMB = 20;
export const maxUploadBytes = maxUploadMB * 1024 * 1024;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export type BranchScope = (string | null)[];

export function canManage(scope: BranchScope, branch: string | null) {
  return scope.includes(null) || scope.includes(branch);
}

export function gallery(event: { thumbnail: string; images: string[] }) {
  return [...new Set([event.thumbnail, ...event.images].filter(Boolean))];
}
