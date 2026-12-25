const teachingTitle = /^(?:picto(?:[\s\p{Pd}]*blox)?|scratch|python)(?=$|[^\p{L}\p{M}])/iu;

export function isTeachingTitle(title: string): boolean {
  return teachingTitle.test(title.normalize("NFKC").trimStart());
}

export function normalizeName(value: string): string {
  return value.normalize("NFKC").trimStart().toLowerCase()
    .replace(/^picto(?:[\s\p{Pd}]*blox)?(?=$|[^\p{L}\p{M}])/u, "pictoblox")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

export interface WhatsAppGroup {
  id: string;
  name: string;
}

export function suggestGroups(title: string, groups: readonly WhatsAppGroup[]): WhatsAppGroup[] {
  if (!isTeachingTitle(title)) return [];
  const normalizedTitle = normalizeName(title);
  return groups.filter(group =>
    isTeachingTitle(group.name) && normalizeName(group.name) === normalizedTitle,
  );
}
