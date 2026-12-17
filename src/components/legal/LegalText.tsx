import { Fragment } from 'react';

export function LegalText({ text, email }: { text: string; email: string }) {
  const parts = text.split('{email}');
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {part}
          {index < parts.length - 1 ? <a href={`mailto:${email}`}>{email}</a> : null}
        </Fragment>
      ))}
    </>
  );
}
