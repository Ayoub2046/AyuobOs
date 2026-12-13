import type { Project } from '../../types';
import { useProjectImageUrl } from '../../services/projectImage';

interface ProjectThumbProps {
  project: Pick<Project, 'name' | 'category' | 'project_image'>;
  size?: number;
  radius?: number;
  fallbackIcon?: string;
  fallbackClassName?: string;
  fallbackStyle?: React.CSSProperties;
}

function defaultProjectIcon(category: string): string {
  const c = (category || '').toLowerCase();
  if (c.includes('edu') || c.includes('learn') || c.includes('academ')) return 'bi-mortarboard-fill';
  if (c.includes('health') || c.includes('clinic') || c.includes('med')) return 'bi-heart-pulse-fill';
  if (c.includes('agri') || c.includes('crop') || c.includes('soil') || c.includes('farm')) return 'bi-tree-fill';
  if (c.includes('research') || c.includes('lab') || c.includes('science')) return 'bi-eyedropper';
  if (c.includes('ai') || c.includes('ml')) return 'bi-cpu-fill';
  if (c.includes('dev') || c.includes('web') || c.includes('app')) return 'bi-code-slash';
  if (c.includes('business') || c.includes('client')) return 'bi-briefcase-fill';
  return 'bi-folder-fill';
}

export default function ProjectThumb({
  project,
  size = 38,
  radius = 11,
  fallbackIcon,
  fallbackClassName = '',
  fallbackStyle,
}: ProjectThumbProps) {
  const imageUrl = useProjectImageUrl(project.project_image);
  const icon = fallbackIcon || defaultProjectIcon(project.category);

  if (imageUrl) {
    return (
      <span
        className={`d-inline-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden ${fallbackClassName}`}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          border: '1px solid var(--ayuob-border)',
          background: '#071b4e',
          ...fallbackStyle,
        }}
      >
        <img
          src={imageUrl}
          alt={project.name}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </span>
    );
  }

  return (
    <span
      className={`d-inline-flex align-items-center justify-content-center flex-shrink-0 ${fallbackClassName}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: 'linear-gradient(145deg, #071b4e 0%, #0d2f85 100%)',
        color: '#ffffff',
        fontSize: `${Math.max(0.8, size * 0.028)}rem`,
        ...fallbackStyle,
      }}
      aria-hidden="true"
    >
      <i className={`bi ${icon}`} />
    </span>
  );
}
