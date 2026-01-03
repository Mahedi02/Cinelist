CREATE DATABASE final_maybe;
USE final_maybe;

-- Users table
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    display_name VARCHAR(255),
    bio TEXT,
    profile_picture_path VARCHAR(255),  -- Path to uploaded image
    role ENUM('user', 'admin', 'superadmin') DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


ALTER TABLE users
CHANGE password password_hash VARCHAR(255) NOT NULL;


CREATE TABLE movies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(255) UNIQUE,
    title VARCHAR(255),
    description TEXT,
    year INT,
    duration INT,
    type ENUM('movie', 'series') NOT NULL,
    averageRating FLOAT DEFAULT 0,
    rating_count INT DEFAULT 0,
    genre VARCHAR(255),
    poster_url VARCHAR(255),
    trailer_url VARCHAR(255)
);

INSERT INTO movies 
(slug, title, description, year,type, duration, genre, poster_url, trailer_url)
VALUES
(
 'onebattleafteranother',
 'One Battle After Another',
 'An epic survival action adventure.',
 2025,
 'movie',
 170,
 'Action, Adventure',
 '/posters/onebattleafteranother.webp',
 '/trailers/onebattleafteranother.mp4'
),
(
 'sinners',
 'Sinners',
 'A high-speed drama set in the world of Formula 1.',
 2025,
 'movie',
 152,
 'Action, Sports',
 '/posters/sinners.webp',
 '/trailers/sinners.mp4'
);

INSERT INTO movies 
(slug, title, description, year,type, duration, genre, poster_url, trailer_url)
VALUES
(
 'mi8',
 'Mission Impossible 8',
 'An epic survival action adventure.',
 2025,
 'movie',
 170,
 'Action, Adventure',
 '/posters/mi8.webp',
 '/trailers/mi8.mp4'
);

-- select * from users;


-- drop table movies;
-- select * from movies;




-- drop table movie_ratings;
CREATE TABLE movie_ratings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    movie_id INT NOT NULL,
    user_id INT NOT NULL,
    rating FLOAT NOT NULL CHECK (rating >= 0 AND rating <= 10),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE(movie_id, user_id),
    FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE
);




-- Seasons table for series
CREATE TABLE seasons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  series_id INT NOT NULL,
  season_number INT NOT NULL,
  title VARCHAR(255),
  description TEXT,
  poster_url VARCHAR(255),
  year INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (series_id) REFERENCES movies(id) ON DELETE CASCADE
);

-- Episodes table for seasons
CREATE TABLE episodes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  season_id INT NOT NULL,
  episode_number INT NOT NULL,
  title VARCHAR(255),
  description TEXT,
  duration INT,
  video_url VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE
);

INSERT INTO movies (slug, title, description, year, type, genre, poster_url, trailer_url)
VALUES ('breaking-bad', 'Breaking Bad', 'A chemistry teacher turns to crime.', 2008, 'series', 'Crime, Drama', '/posters/bb.webp', '/trailers/bb.mp4');

INSERT INTO seasons (series_id, season_number, title, year) 
VALUES (LAST_INSERT_ID(), 1, 'Season 1', 2008);
INSERT INTO episodes (season_id, episode_number, title, duration, video_url) 
VALUES (LAST_INSERT_ID(), 1, 'Pilot', 58, '/trailers/squidgame.mp4');

-- Insert episode 2 for season 1
INSERT INTO episodes (season_id, episode_number, title, description, duration, video_url)
VALUES (
  (SELECT id FROM seasons WHERE series_id = (SELECT id FROM movies WHERE slug = 'breaking-bad') AND season_number = 1),
  2,
  'Cats in the Bag...',
  'Description for Episode 2',
  48,
  '/trailers/squidgame.mp4'
);

-- New season for breaking bad
INSERT INTO seasons (series_id, season_number, title, description, year)
VALUES (
  (SELECT id FROM movies WHERE slug = 'breaking-bad'),
  2,
  'Season 2',
  'Description for Season 2',
  2009
);
-- new season episode 1
INSERT INTO episodes (season_id, episode_number, title, description, duration, video_url)
VALUES (
  LAST_INSERT_ID(),
  1,
  'Seven Thirty-Seven',
  'Description for Season 2 Episode 1',
  48,
  '/trailers/squidgame.mp4'
);

-- table to store which user added which movie/series to list
CREATE TABLE user_lists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    movie_id INT NOT NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, movie_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE
);
