import { z } from "zod";

// Zod probes `new Function` when an object schema is built, which the CSP blocks and reports as a
// violation (#70). Import this module before anything that builds schemas (@sva/contracts, lib/*).
z.config({ jitless: true });
