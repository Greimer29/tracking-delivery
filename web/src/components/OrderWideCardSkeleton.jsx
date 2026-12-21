import './order-wide-card.css'
import './skeleton.css'

/**
 * Silueta de {@link OrderWideCard} mientras cargan datos (shimmer tipo Quasar).
 */
export default function OrderWideCardSkeleton({ withAssignee = false }) {
  return (
    <article className={`owc owc--skeleton${withAssignee ? ' owc--has-assignee' : ''}`} aria-hidden="true">
      <div className="owc__header-row">
        <div className="owc__header owc__header--skeleton">
          {withAssignee ? (
            <div className="owc__assignee">
              <span className="sk sk-circle" />
              <span className="sk sk-line sk-line--sm sk-w-40" style={{ marginTop: '0.15rem' }} />
            </div>
          ) : null}
          <div className="owc__center">
            <span className="sk sk-line sk-line--xl sk-w-85" />
            <div className="owc__center-foot">
              <span className="sk sk-line sk-w-55" />
              <span className="sk sk-line sk-w-40" />
            </div>
            <div className="owc__badges" style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <span className="sk sk-pill--sm" />
              <span className="sk sk-pill--sm" />
            </div>
          </div>
        </div>
        <div className="owc__header-end">
          <span className="sk sk-line sk-w-40" style={{ width: '4.5rem', height: '0.55rem' }} />
          <span className="sk sk-line" style={{ width: '4.75rem', height: '1.15rem' }} />
        </div>
      </div>
    </article>
  )
}
