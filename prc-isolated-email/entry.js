import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import {mountEmailEvaluation} from './auth.js?v=prc-email-eval-v1';
mountEmailEvaluation({createClient});
