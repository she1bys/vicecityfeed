type PageHeaderProps = {
  kicker: string;
  title: string;
  description: string;
};

export function PageHeader({ kicker, title, description }: PageHeaderProps) {
  return (
    <header className="page-header reveal mb-7 sm:mb-10">
      <p className="leonida-kicker mb-3 sm:mb-4">{kicker}</p>
      <h1 className="poster-title text-white text-[2.9rem] text-balance break-words sm:text-6xl lg:text-7xl">{title}</h1>
      <span aria-hidden className="title-rule mt-4" />
      <p className="mt-3 max-w-2xl text-base leading-snug font-bold text-white sm:mt-4 sm:text-lg md:text-xl">
        {description}
      </p>
    </header>
  );
}
