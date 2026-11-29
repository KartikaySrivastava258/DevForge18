/**
 * Hindi for the messages DevForge's API sends (server/src). The key is the English message exactly as the server
 * writes it, with {0}, {1}… where the server inserts a value; the value is the Hindi, using the same {n}.
 * scripts/lib/i18n.test.ts checks that every message the server can send is here.
 */
export const serverMessages: Readonly<Record<string, string>> = {};
