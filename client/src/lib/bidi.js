// Canvas text is drawn right-to-left for Arabic, which reverses the groups of
// a phone number ("+961 3 123456" -> "123456 3 961+") and moves the @ of a
// handle to the end. Wrapping a value in Unicode LTR isolates keeps its own
// left-to-right order inside the Arabic line.
export const ltrText = (value) => (value ? `\u2066${value}\u2069` : value);
