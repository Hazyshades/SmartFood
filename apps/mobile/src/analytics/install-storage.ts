import type { InstallStorage } from "@smartfood/shared";

let installId: string | null = null;

/** R4 replaces this ephemeral holder with persistent device storage. */
export const installStorage: InstallStorage = {
  read() {
    return installId;
  },
  write(id) {
    installId = id;
  },
};
