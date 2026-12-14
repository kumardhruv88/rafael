import { ButtonLink, Chip } from '../ui/primitives';

export function ComingSoon({ title, step, description }: { title: string; step: number; description: string }) {
  return (
    <div className="grid h-full place-items-center p-8">
      <div className="glass max-w-md space-y-4 p-8 text-center">
        <Chip tone="caution">In development · Step {step}</Chip>
        <h1 className="font-display text-4xl font-extrabold tracking-wide uppercase">{title}</h1>
        <p className="text-sm text-fg-2">{description}</p>
        <div className="flex justify-center gap-2">
          <ButtonLink to="/hangar" variant="primary">
            Back to hangar
          </ButtonLink>
          <ButtonLink to="/">Main menu</ButtonLink>
        </div>
      </div>
    </div>
  );
}
