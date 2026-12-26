import { memo, type Ref } from 'react';

interface Props {
  ref: Ref<HTMLInputElement>;
  label: string;
  placeholder: string;
  maxLength: number;
  readOnly?: boolean;
}

// The browser alone keeps the text, and it is read when the form is sent. With `value` and `onChange`, React writes to
// the field after every key. For one fan the cursor then jumped to the start, and "Hi" became "iH".
// No `type` for the same reason: React sets it again after every key. `memo` skips the redraws for new balls.
export const TextBox = memo(function TextBox({ ref, label, placeholder, maxLength, readOnly }: Props) {
  return (
    <input
      ref={ref}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      readOnly={readOnly}
      className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-night px-4 text-base placeholder:text-dim"
    />
  );
});
