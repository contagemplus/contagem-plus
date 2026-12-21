export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-full w-full t-route-enter">
      {children}
    </div>
  );
}
