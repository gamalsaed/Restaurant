// Opens the route in Google Maps, the app if the phone has it
export const getDirectionsUrl = (latitude: number, longitude: number) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: `${latitude},${longitude}` })}`;
