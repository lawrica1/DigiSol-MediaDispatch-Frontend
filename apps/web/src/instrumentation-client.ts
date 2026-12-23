// Runs in the browser before the app's own code.
import { config } from 'zod';

// Zod checks whether it may compile validators with `Function(...)`. Our content security policy forbids eval, and
// Firefox reports that check as a console error even though Zod catches it, so the check is switched off here.
config({ jitless: true });
