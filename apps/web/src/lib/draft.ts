/**
 * The file picked on the upload screen, handed to the check screen. It lives in memory only: a
 * reload asks the user to pick the file again, and nothing is stored before the user confirms.
 */
export type Draft = {
  file: File;
  /** The template picked in the gallery. */
  templateId?: string;
};

let draft: Draft | null = null;

export const setDraft = (next: Draft) => {
  draft = next;
};
export const getDraft = () => draft;
export const clearDraft = () => {
  draft = null;
};
