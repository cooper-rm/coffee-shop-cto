// What a change expires. updateTag expires one tagged read; revalidatePath redraws a whole page.
export const expired: string[] = [];
export const redrawn: string[] = [];
export function updateTag(tag: string): void { expired.push(tag); }
export function revalidatePath(path: string): void { redrawn.push(path); }
