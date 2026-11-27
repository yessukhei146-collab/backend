CREATE TABLE series (
    id SERIAL PRIMARY KEY, 
    title VARCHAR(255) NOT NULL,
    status VARCHAR (20)  NOT NULL,
);
ALTER TABLE series ADD episode INT;
ALTER TABLE series ADD profileID INT;
ALTER TABLE series ADD season INT;
ALTER TABLE series ADD rating INT;
ALTER TABLE series ADD userId VARCHAR(255);

ALTER TABLE series
ADD CONSTRAINT fk_Profile
FOREIGN KEY (ProfileID)
REFERENCES profile(id);

CREATE TABLE profile (
    id SERIAL PRIMARY KEY, 
    DisplayName VARCHAR (20)  NOT NULL
)
ALTER TABLE series
ADD COLUMN image_url TEXT;