import { Button, type ButtonProps } from '@/components/ui/button';

/** Existing design-system control with the approved Round 4 presentation. */
export default function PreviewButton({ className, ...props }: ButtonProps) {
  return <Button variant="preview" {...props} className={className} />;
}