import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return <footer className="app-footer"><div className="app-footer__inner"><span>© {new Date().getFullYear()} PeerPrep. Made for the work in progress.</span><div className="app-footer__links"><Link to="/">Home</Link><Link to="/experiences">Experiences</Link><Link to="/find-interview">Practice</Link></div></div></footer>;
}
