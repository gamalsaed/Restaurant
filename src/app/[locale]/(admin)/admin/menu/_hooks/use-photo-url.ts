import { useEffect, useState } from "react";

// An address in the browser for a picture that isn't uploaded yet
export function usePhotoUrl(photo?: Blob) {
  const [photoUrl, setPhotoUrl] = useState<string>();

  useEffect(() => {
    if (!photo) return;
    const created = URL.createObjectURL(photo);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address has to be made and released together
    setPhotoUrl(created);
    return () => {
      URL.revokeObjectURL(created);
      setPhotoUrl(undefined);
    };
  }, [photo]);

  return photoUrl;
}
