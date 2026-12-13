
require('dotenv').config()

const { MongoClient, ObjectId } = require('mongodb')
const express = require('express')
const path = require('path')

const app = express()
const PORT = 3000

app.use(express.json())

// Middleware: Allow frontend applications to access the backend
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*')
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept')

    if (req.method === 'OPTIONS') {
        return res.sendStatus(200)
    }

    next()
})

// Middleware: Log incoming requests
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url} - ${new Date().toLocaleString()}`)
  next()
})

// Middleware: Serve lesson images from the public/images folder
app.use('/images', express.static(path.join(__dirname, 'public/images')))

// Return an error when an image cannot be found
app.use('/images', (req, res) => {
    res.status(404).json({ message: 'Image not found' })
})

const client = new MongoClient(process.env.MONGODB_URI)
let lessonsCollection
let ordersCollection

async function connectToMongoDB() {
  try {
    await client.connect()

    console.log('You successfully connected to MongoDB!')

    const db = client.db('afterSchoolDB')
    lessonsCollection = db.collection('lessons')
    ordersCollection = db.collection('orders')

const lessons = [
  { subject: 'Mathematics', location: 'Room 1', price: 500, spaces: 10, icon: '📐', image: 'Mathematics.jpeg' },
  { subject: 'Swimming', location: 'Pool A', price: 700, spaces: 8, icon: '🏊', image: 'Swimming.jpeg' },
  { subject: 'Music', location: 'Room 2', price: 600, spaces: 12, icon: '🎵', image: 'Music.jpeg' },
  { subject: 'Coding', location: 'Computer Lab', price: 800, spaces: 10, icon: '💻', image: 'Code.jpeg' },
  { subject: 'Art & Craft', location: 'Room 3', price: 450, spaces: 15, icon: '🎨', image: 'Art and Craft.jpeg' },
  { subject: 'Dance', location: 'Dance Studio', price: 550, spaces: 10, icon: '💃', image: 'Dance.jpeg' },
  { subject: 'Science', location: 'Science Lab', price: 650, spaces: 12, icon: '🔬', image: 'Science.jpeg' },
  { subject: 'Football', location: 'Sports Ground', price: 500, spaces: 20, icon: '⚽', image: 'Football.jpeg' },
  { subject: 'French', location: 'Room 4', price: 400, spaces: 10, icon: '📚', image: 'French_.jpeg' },
  { subject: 'Drama', location: 'Hall', price: 600, spaces: 12, icon: '🎭', image: 'Drama.jpeg' }
]

for (const lesson of lessons) {
  await lessonsCollection.updateOne(
    { subject: lesson.subject },
    { $setOnInsert: lesson },
    { upsert: true }
  )

  // Add or update the lesson image
  await lessonsCollection.updateOne(
    { subject: lesson.subject },
    { $set: { image: lesson.image } }
  )
}

    console.log('Lessons saved successfully!')

  } catch (err) {
    console.error('MongoDB connection failed:')
    console.error(err)
    process.exit(1)
  }
}

// GET endpoint: Retrieve all lessons
app.get('/lessons', async (req, res) => {
  try {
    const lessons = await lessonsCollection.find().toArray()
    res.json(lessons)
  } 
  catch (error) {
    console.error('Error fetching lessons:', error)
    res.status(500).json({ message: 'Error fetching lessons' })
  }
})


// GET endpoint: Search lessons
app.get('/search/:query', async (req, res) => {
  try {
    const searchTerm = req.params.query

    const lessons = await lessonsCollection.find({
      $expr: {
        $or: [
          {
            $regexMatch: {
              input: '$subject',
              regex: searchTerm,
              options: 'i'
            }
          },
          {
            $regexMatch: {
              input: '$location',
              regex: searchTerm,
              options: 'i'
            }
          },
          {
            $regexMatch: {
              input: { $toString: '$price' },
              regex: searchTerm,
              options: 'i'
            }
          },
          {
            $regexMatch: {
              input: { $toString: '$spaces' },
              regex: searchTerm,
              options: 'i'
            }
          }
        ]
      }
    }).toArray()

    res.json(lessons)
  } catch (error) {
    res.status(500).json({ message: 'Error searching lessons' })
  }
})



// POST endpoint: Save a customer order
app.post('/orders', async (req, res) => {
  try {
    const { customerName, customerPhone, lessons, total } = req.body

    // Validate customer name
    if (typeof customerName !== 'string' ||
        !/^[A-Za-z ]+$/.test(customerName.trim())) {
      return res.status(400).json({
        message: 'Customer name must contain letters only'
      })
    }

    // Validate customer phone number
    if (typeof customerPhone !== 'string' ||
        !/^[0-9]+$/.test(customerPhone)) {
      return res.status(400).json({
        message: 'Phone number must contain digits only'
      })
    }

    // Validate order lessons
    if (!Array.isArray(lessons) || lessons.length === 0) {
      return res.status(400).json({
        message: 'Order must contain at least one lesson'
      })
    }

    // Validate order total
if (
  !Array.isArray(lessons) ||
  lessons.length === 0 ||
  lessons.some(lesson =>
    !lesson ||
    typeof lesson.subject !== 'string' ||
    lesson.subject.trim() === ''
  )
) {
  return res.status(400).json({
    message: 'Order must contain valid lessons'
  })
}

    // Save valid order to MongoDB
    const result = await ordersCollection.insertOne({
      customerName: customerName.trim(),
      customerPhone,
      lessons,
      total,
      createdAt: new Date()
    })

    res.status(201).json({
      message: 'Order saved successfully!',
      orderId: result.insertedId
    })

  } catch (error) {
    console.error('Error saving order:', error)

    res.status(500).json({
      message: 'Error saving order'
    })
  }
})


// GET endpoint: Retrieve enrolment number for a lesson
app.get('/enrolment/:lessonid', async (req, res) => {
  try {
    const lessonId = req.params.lessonid

    // Count purchased places for this lesson
    const result = await ordersCollection.aggregate([
      { $unwind: '$lessons' },
      { $match: { 'lessons.lessonId': lessonId } },
      { $count: 'enrolment' }
    ]).toArray()

    const enrolmentNumber = result.length > 0
      ? result[0].enrolment
      : 0

    res.json({
      lessonId,
      enrolment: enrolmentNumber
    })

  } catch (error) {
    console.error('Error fetching enrolment:', error)

    res.status(500).json({
      message: 'Error fetching enrolment'
    })
  }
})




// GET endpoint: Retrieve all teachers
app.get('/teachers', async (req, res) => {
  try {
    const teacherList = await lessonsCollection.aggregate([
      {
        $match: {
          teacherFirstName: { $exists: true, $ne: '' },
          teacherLastName: { $exists: true, $ne: '' }
        }
      },
      {
        $group: {
          _id: {
            firstName: '$teacherFirstName',
            lastName: '$teacherLastName'
          }
        }
      },
      {
        $project:  {
          _id: 0,
          firstName: '$_id.firstName',
          lastName: '$_id.lastName'
        }
      },
      { $sort: { firstName: 1 } }
    ]).toArray()
        res.json(teacherList)

  } catch (error) {
    console.error('Error fetching teachers:', error)
    res.status(500).json({ message: 'Error fetching teachers' })
  }
})


// GET endpoint: Retrieve lessons taught by a selected teacher
app.get('/teachers/:firstname/:lastname', async (req, res) => {
  try {
    const { firstname, lastname } = req.params

    const teacherLessons = await lessonsCollection.find({
      teacherFirstName: {
        $regex: `^${firstname}$`,
        $options: 'i'
      },
      teacherLastName: {
        $regex: `^${lastname}$`,
        $options: 'i'
      }
    }).toArray()

    res.json(teacherLessons)

  } catch (error) {
    console.error('Error fetching teacher lessons:', error)

    res.status(500).json({
      message: 'Error fetching teacher lessons'
    })
  }
})





app.put('/lessons/:id', async (req, res) => {
  try {
    const { id } = req.params
    const updates = req.body

    // Check if the lesson ID is valid
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid lesson ID' })
    }

    // Only allow these lesson attributes to be updated
    const allowedFields = ['subject', 'location', 'price', 'spaces', 'icon']

    const updateData = {}

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        updateData[field] = updates[field]
      }
    }

    // Check that at least one valid field was provided
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No valid fields provided' })
    }




        // Validate text fields
    if (updateData.subject !== undefined &&
        (typeof updateData.subject !== 'string' || updateData.subject.trim() === '')) {
      return res.status(400).json({
        message: 'Subject must be a non-empty string'
      })
    }

    if (updateData.location !== undefined &&
        (typeof updateData.location !== 'string' || updateData.location.trim() === '')) {
      return res.status(400).json({
        message: 'Location must be a non-empty string'
      })
    }

    if (updateData.icon !== undefined &&
        typeof updateData.icon !== 'string') {
      return res.status(400).json({
        message: 'Icon must be a string'
      })
    }

    // Validate price and spaces
    if (updateData.price !== undefined &&
        (typeof updateData.price !== 'number' || updateData.price < 0)) {
      return res.status(400).json({ message: 'Price must be a non-negative number' })
    }

    if (updateData.spaces !== undefined &&
        (!Number.isInteger(updateData.spaces) || updateData.spaces < 0)) {
      return res.status(400).json({ message: 'Spaces must be a non-negative whole number' })
    }

    // Update the lesson in MongoDB
    const result = await lessonsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    )

    if (result.matchedCount === 0) {
      return res.status(404).json({ message: 'Lesson not found' })
    }

    res.json({ message: 'Lesson updated successfully!' })

  } catch (error) {
    res.status(500).json({ message: 'Error updating lesson' })
  }
})


// Connect to database, then start server
connectToMongoDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`)
  })
})
