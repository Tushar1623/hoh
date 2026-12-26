import React from 'react';
import { Link } from 'react-router-dom';

export const EventCard = ({ event }) => {
  if (!event) return null;

  const eventDate = new Date(event.dateTime);
  const validDate = !isNaN(eventDate.getTime());

  const dayNum = validDate
    ? eventDate.toLocaleDateString('en-IN', { day: '2-digit' })
    : '--';
  const monthYear = validDate
    ? eventDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }).toUpperCase()
    : 'SOON';
  const weekday = validDate
    ? eventDate.toLocaleDateString('en-IN', { weekday: 'long' }).toUpperCase()
    : 'UPCOMING SHOW';

  const formattedTime = validDate
    ? eventDate.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).toUpperCase()
    : '7:00 PM ONWARDS';

  return (
    <article className="next-event-card event-ticket-stub">
      <div className="event-stub-date-col">
        <span className="event-city-badge">
          <span className="material-symbols-outlined">location_on</span>
          <span>{event.city}</span>
        </span>
        <div className="event-calendar-block">
          <span className="event-cal-month">{monthYear}</span>
          <span className="event-cal-day">{dayNum}</span>
          <span className="event-cal-weekday">{weekday}</span>
        </div>
        <span className="event-time-chip">
          <span className="material-symbols-outlined">schedule</span>
          <span>{formattedTime}</span>
        </span>
      </div>

      <div className="event-stub-divider" aria-hidden="true" />

      <div className="event-stub-main">
        <div className="next-event-header">
          <span className="event-status-badge">{event.status || 'UPCOMING'}</span>
          {event.prize && (
            <div className="next-event-prize">
              <span className="material-symbols-outlined" style={{ fontSize: '16px', color: 'var(--yellow)' }}>
                emoji_events
              </span>
              <span className="prize-label">WINNER PURSE:</span>
              <span className="prize-value">{event.prize} CASH</span>
            </div>
          )}
        </div>

        <h3 className="next-event-title">{event.title}</h3>

        <p className="next-event-venue">
          <span className="material-symbols-outlined">nightlife</span>
          <span>{event.venue}</span>
        </p>

        {event.description && (
          <p className="next-event-description">{event.description}</p>
        )}

        <div className="next-event-actions">
          <Link to="/participate" className="btn btn-secondary">
            <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>mic</span>
            <span>PARTICIPATE</span>
          </Link>
          <Link to="/tickets" className="btn btn-primary">
            <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>confirmation_number</span>
            <span>GET TICKETS</span>
          </Link>
        </div>
      </div>
    </article>
  );
};

export default EventCard;
