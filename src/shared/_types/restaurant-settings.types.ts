// What anyone may see about the restaurant, signed in or not
export type PublicRestaurantSettings =
  | {
      isConfigured: true;
      nameAr: string;
      nameEn: string | null;
      isOpen: boolean;
      // "HH:mm" in the timezone below, only information
      openingTime: string | null;
      closingTime: string | null;
      minimumOrderAmount: string;
      currency: string;
      timezone: string;
    }
  // Nothing can be ordered until the restaurant is set up
  | { isConfigured: false; isOpen: false };

export type PublicRestaurantSettingsResponse = { success: true; data: PublicRestaurantSettings };
