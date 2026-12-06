import { realBrowserApis } from "./firefox.js";
import { startBackground } from "./background.js";

// Entry point for the Firefox MV3 event page. All listeners are registered
// synchronously by startBackground at module startup.
startBackground(realBrowserApis());
