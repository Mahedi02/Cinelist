CREATE DATABASE cinelist;
USE cinelist;

CREATE TABLE movies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(255) UNIQUE,
    title VARCHAR(255),
    description TEXT,
    year INT,
    duration INT,
    rating DECIMAL(3,1),
    genre VARCHAR(255),
    poster_url VARCHAR(255),
    trailer_url VARCHAR(255)
);

-- Users table with profile fields
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(255),
    bio TEXT,
    avatar_url VARCHAR(255) DEFAULT '/Images/pp.jpg',
    is_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User lists (watchlist)
CREATE TABLE user_lists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    movie_id INT NOT NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_movie (user_id, movie_id)
);

-- Movie ratings
CREATE TABLE movie_ratings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    movie_id INT NOT NULL,
    user_id INT NOT NULL,
    rating DECIMAL(3,1) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_movie_rating (user_id, movie_id)
);

-- Seasons table for series
CREATE TABLE seasons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    series_id INT NOT NULL,
    season_number INT NOT NULL,
    title VARCHAR(255),
    description TEXT,
    FOREIGN KEY (series_id) REFERENCES movies(id) ON DELETE CASCADE,
    UNIQUE KEY unique_series_season (series_id, season_number)
);

-- Episodes table
CREATE TABLE episodes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    season_id INT NOT NULL,
    episode_number INT NOT NULL,
    title VARCHAR(255),
    description TEXT,
    duration INT,
    video_url VARCHAR(255),
    FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE,
    UNIQUE KEY unique_season_episode (season_id, episode_number)
);

INSERT INTO movies 
(slug, title, description, year, duration, rating, genre, poster_url, trailer_url)
VALUES
(
 'onebattleafteranother',
 'One Battle After Another',
 'An epic survival action adventure.',
 2025,
 170,
 8.5,
 'Action, Adventure',
 '/posters/onebattleafteranother.jpg',
 '/trailers/onebattleafteranother.mp4'
),
(
 'sinners',
 'Sinners',
 'A high-speed drama set in the world of Formula 1.',
 2025,
 152,
 8.0,
 'Action, Sports',
 '/posters/sinners.jpg',
 '/trailers/sinners.mp4'
);

-- Migration: Add missing columns to users table (run if table already exists)
-- ALTER TABLE users ADD COLUMN display_name VARCHAR(255);
-- ALTER TABLE users ADD COLUMN bio TEXT;
-- ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255) DEFAULT '/Images/pp.jpg';
-- ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT FALSE;
-- ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
