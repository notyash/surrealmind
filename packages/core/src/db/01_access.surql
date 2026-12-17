DEFINE ACCESS OVERWRITE account ON DATABASE TYPE RECORD
    SIGNUP (
        CREATE user CONTENT {
            username: $username,
            email: $email,
            passwordHash: IF $password != NONE AND string::len($password) >= 8 { crypto::argon2::generate($password) } ELSE { THROW "Password must be at least 8 characters." }
        }
    )
    SIGNIN (
        SELECT * FROM user
        WHERE email = string::lowercase($email)
        AND passwordHash != NONE
        AND crypto::argon2::compare(passwordHash, $password)
    )
    DURATION FOR TOKEN 7d, FOR SESSION 7d;