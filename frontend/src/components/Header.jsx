import React, { useEffect, useState, useRef } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, LogOut, Search, CalendarDays, BriefcaseBusiness, Menu, Moon, Settings, Sun, UserRound, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const Header = () => {
  const dialog = useRef(null);
  const [query, setQuery] = useState('');
  const openSearch = () => {
    setAccountOpen(false);
    setMenuOpen(false);
    setQuery('');
    dialog.current?.showModal();
    dialog.current?.querySelector('input')?.focus();
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, logout, isAuthenticated } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); setAccountOpen(false); }, [location.pathname, location.hash]);
  useEffect(() => {
    const close = (event) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearch(); }
      if (event.key === 'Escape') { setMenuOpen(false); setAccountOpen(false); } };
    const closeOutside = (event) => { if (!event.target.closest('.account-menu')) setAccountOpen(false); };
    window.addEventListener('keydown', close);
    document.addEventListener('pointerdown', closeOutside);
    return () => { window.removeEventListener('keydown', close); document.removeEventListener('pointerdown', closeOutside); };
  }, []);
  const links = isAuthenticated
    ? [{ label: 'Overview', to: '/dashboard' }, { label: 'Practice', to: '/find-interview' }, { label: 'AI interview', to: '/ai-interview' }, { label: 'My interviews', to: '/my-interviews' }, { label: 'Experiences', to: '/experiences' }, { label: 'Feedback', to: '/feedback' }]
    : [{ label: 'The platform', to: '/#features' }, { label: 'How it works', to: '/#how-it-works' }, { label: 'Experiences', to: '/experiences' }];
  const shortcuts = [...links, ...(isAuthenticated ? [
    { label: 'Edit education', to: '/profile#education' },
    { label: 'Interviewer details', to: '/profile#professional' },
    { label: 'Interview history', to: '/my-interviews#history' },
    { label: 'Settings', to: '/settings' },
  ] : [{ label: 'Sign in', to: '/login' }, { label: 'Create account', to: '/register' }])];
  const results = shortcuts.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  const signOut = () => { logout(); setMenuOpen(false); setAccountOpen(false); navigate('/login'); };
  return <header className="site-header">
    <div className="site-header__inner">
      <Link to={isAuthenticated ? '/dashboard' : '/'} className="brand" aria-label="PeerPrep home"><span className="brand__mark"><span>p</span><span>p</span></span><span>peerprep<span className="brand__dot">.</span></span></Link>
      <nav className="site-nav" aria-label="Main navigation">{links.map(link => <NavLink key={link.to} to={link.to} end={link.to === '/dashboard'} className={({ isActive }) => `site-nav__link ${isActive && !link.to.includes('#') ? 'is-active' : ''}`}>{link.label}</NavLink>)}</nav>
      <div className="site-header__actions">
        <button type="button" onClick={openSearch} className="icon-button" aria-label="Search pages" title="Search pages (Ctrl or Command + K)"><Search size={18}/></button>
        <button type="button" onClick={toggleTheme} className="icon-button" aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'} title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}>{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button>
        {isAuthenticated ? <div className="account-menu"><button type="button" onClick={() => { setMenuOpen(false); setAccountOpen(!accountOpen); }} className="account-trigger" aria-expanded={accountOpen} aria-haspopup="menu"><span className="account-avatar">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span><span className="account-name">{user?.name?.split(' ')[0]}</span><ChevronDown size={15} /></button>{accountOpen && <div className="account-popover" role="menu"><div className="account-popover__intro"><strong>{user?.name}</strong><span>{user?.email}</span></div><Link role="menuitem" to="/profile"><UserRound size={16} /> Profile</Link><Link role="menuitem" to="/profile#professional"><BriefcaseBusiness size={16}/> Interviewer details</Link><Link role="menuitem" to="/my-interviews#history"><CalendarDays size={16}/> Interview history</Link><Link role="menuitem" to="/settings"><Settings size={16} /> Settings</Link><button role="menuitem" onClick={signOut}><LogOut size={16} /> Sign out</button></div>}</div> : <div className="header-auth"><Link to="/login" className="header-login">Sign in</Link><Link to="/register" className="button button--dark button--small">Get started <ArrowUpRight size={15} /></Link></div>}
        <button type="button" className="mobile-toggle icon-button" onClick={() => { setAccountOpen(false); setMenuOpen(!menuOpen); }} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
      </div>
    </div>
    {menuOpen && <nav className="mobile-nav" aria-label="Mobile navigation">{links.map(link => <Link key={link.to} to={link.to} onClick={() => setMenuOpen(false)}>{link.label}<ArrowUpRight size={15} /></Link>)}{isAuthenticated ? <><Link to="/profile" onClick={() => setMenuOpen(false)}>Profile <UserRound size={15} /></Link><Link to="/settings" onClick={() => setMenuOpen(false)}>Settings <Settings size={15}/></Link><button onClick={signOut}>Sign out <LogOut size={15} /></button></> : <div className="mobile-nav__auth"><Link to="/login" onClick={() => setMenuOpen(false)}>Sign in</Link><Link to="/register" onClick={() => setMenuOpen(false)}>Get started</Link></div>}</nav>}
    <dialog ref={dialog} className="jump-dialog" aria-label="Search pages" onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="p-3">
        <div className="mb-2 flex items-center gap-3 border-b border-slate-200 px-3 pb-3 dark:border-slate-700">
          <Search size={19}/>
          <input type="search" aria-label="Find a page" className="min-w-0 flex-1 bg-transparent py-2" value={query} placeholder="Find a page..." onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && results.length) { dialog.current.close(); navigate(results[0].to); } }}/>
          <button onClick={() => dialog.current.close()} aria-label="Close search" className="icon-button"><X size={17}/></button>
        </div>
        {results.map(item => <Link key={item.to} to={item.to} onClick={() => dialog.current.close()} className="flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium hover:bg-indigo-50 dark:hover:bg-indigo-950">{item.label}<ArrowUpRight size={16}/></Link>)}
        {!results.length && <p className="p-4 text-sm">No pages found. Try a shorter search.</p>}
      </div>
    </dialog>
  </header>;
};
export default Header;
