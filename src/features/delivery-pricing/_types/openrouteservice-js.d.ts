// The package ships no types. Only the part we use is declared, as written in version 0.4.1
declare module "openrouteservice-js" {
  type DirectionsRequest = {
    profile: "driving-car";
    format: "json";
    // [longitude, latitude]
    coordinates: [number, number][];
    units: "m";
    geometry: boolean;
    instructions: boolean;
  };

  interface Directions {
    // Checked with Zod by the caller
    calculate(request: DirectionsRequest): Promise<unknown>;
  }

  interface DirectionsConstructor {
    // timeout is in milliseconds, it aborts the request
    new (options: { api_key: string; host: string; timeout: number }): Directions;
  }

  const Openrouteservice: { Directions: DirectionsConstructor };
  export default Openrouteservice;
}
